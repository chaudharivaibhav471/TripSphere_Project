require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { pool } = require('./db');
const { signToken, auth, allow } = require('./auth');

const app = express();
app.use(helmet());
app.use(cors({ origin: true }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 60_000, limit: 120 }));
app.get('/health', async (_req,res) => {
  try { await pool.query('SELECT 1'); res.json({status:'ok',service:'tripsphere-api'}); }
  catch { res.status(503).json({status:'unavailable'}); }
});
app.get('/openapi.json', (_req,res) => res.sendFile(require('path').join(__dirname,'../openapi.json')));
app.get('/docs', (_req,res) => res.type('html').send('<html><body><h2>TripSphere API</h2><p>OpenAPI document: <a href="/openapi.json">/openapi.json</a></p></body></html>'));

app.post('/api/v1/auth/login', async (req,res,next) => {
  try {
    const input = z.object({email:z.string().email(),password:z.string().min(8)}).parse(req.body);
    const q = await pool.query('SELECT id,name,email,password_hash,role FROM users WHERE email=$1',[input.email.toLowerCase()]);
    if (!q.rowCount || !(await bcrypt.compare(input.password,q.rows[0].password_hash))) return res.status(401).json({error:{code:'BAD_CREDENTIALS',message:'Email or password is incorrect'}});
    const u=q.rows[0]; res.json({token:signToken(u),user:{id:u.id,name:u.name,email:u.email,role:u.role}});
  } catch(e){ next(e); }
});

app.get('/api/v1/properties', async (req,res,next) => {
  try {
    const term = String(req.query.destination || '');
    const q = await pool.query(`SELECT p.id,p.name,p.destination,p.description,p.address,p.rating,
      COALESCE(json_agg(json_build_object('id',r.id,'name',r.name,'nightlyRate',r.nightly_rate,'currency',r.currency,'capacity',r.capacity)) FILTER (WHERE r.id IS NOT NULL),'[]') rooms
      FROM properties p LEFT JOIN room_types r ON r.property_id=p.id
      WHERE ($1='' OR p.destination ILIKE '%'||$1||'%' OR p.name ILIKE '%'||$1||'%')
      GROUP BY p.id ORDER BY p.rating DESC LIMIT 50`,[term]);
    res.json({data:q.rows});
  } catch(e){next(e);}
});
app.get('/api/v1/properties/:id/rooms', async (req,res,next)=>{
  try { const q=await pool.query('SELECT id,name,description,nightly_rate,currency,capacity,total_rooms FROM room_types WHERE property_id=$1',[req.params.id]); res.json({data:q.rows}); }
  catch(e){next(e);}
});

const holdSchema=z.object({roomTypeId:z.string().uuid(),checkIn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),checkOut:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)});
app.post('/api/v1/holds',auth,async(req,res,next)=>{
  const client=await pool.connect();
  try {
    const v=holdSchema.parse(req.body);
    if(v.checkOut<=v.checkIn) return res.status(400).json({error:{code:'INVALID_DATES',message:'Check-out must be after check-in'}});
    await client.query('BEGIN');
    await client.query("UPDATE inventory_holds SET status='expired' WHERE status='active' AND expires_at < now()");
    const room=await client.query('SELECT id,nightly_rate,currency,total_rooms FROM room_types WHERE id=$1 FOR UPDATE',[v.roomTypeId]);
    if(!room.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:{code:'ROOM_NOT_FOUND',message:'Room type not found'}});}
    const occupied=await client.query(`SELECT count(*)::int n FROM inventory_holds WHERE room_type_id=$1 AND status IN ('active','confirmed') AND date_range && daterange($2::date,$3::date,'[)')`,[v.roomTypeId,v.checkIn,v.checkOut]);
    if(occupied.rows[0].n>=room.rows[0].total_rooms){await client.query('ROLLBACK');return res.status(409).json({error:{code:'NO_AVAILABILITY',message:'No rooms available for these dates'}});}
    const expires = Number(process.env.HOLD_MINUTES || 15);
    const h=await client.query(`INSERT INTO inventory_holds(room_type_id,user_id,date_range,status,expires_at)
      VALUES($1,$2,daterange($3::date,$4::date,'[)'),'active',now()+($5||' minutes')::interval) RETURNING id,expires_at`,[v.roomTypeId,req.user.sub,v.checkIn,v.checkOut,String(expires)]);
    await client.query('COMMIT');
    res.status(201).json({data:{holdId:h.rows[0].id,expiresAt:h.rows[0].expires_at,nightlyRate:room.rows[0].nightly_rate,currency:room.rows[0].currency}});
  } catch(e){await client.query('ROLLBACK').catch(()=>{}); if(e.code==='23P01') return res.status(409).json({error:{code:'INVENTORY_CONFLICT',message:'Dates were just reserved by another traveler'}}); next(e);}
  finally{client.release();}
});

app.post('/api/v1/holds/:id/confirm',auth,async(req,res,next)=>{
 const client=await pool.connect();
 try {
  await client.query('BEGIN');
  const h=await client.query(`SELECT h.*,r.nightly_rate,r.currency FROM inventory_holds h JOIN room_types r ON r.id=h.room_type_id WHERE h.id=$1 FOR UPDATE`,[req.params.id]);
  if(!h.rowCount || h.rows[0].user_id!==req.user.sub){await client.query('ROLLBACK');return res.status(404).json({error:{code:'HOLD_NOT_FOUND',message:'Active hold not found'}});}
  const hold=h.rows[0];
  if(hold.status!=='active'||new Date(hold.expires_at)<new Date()){await client.query("UPDATE inventory_holds SET status='expired' WHERE id=$1",[hold.id]);await client.query('COMMIT');return res.status(409).json({error:{code:'HOLD_EXPIRED',message:'Please search and select dates again'}});}
  const days=Math.round((new Date(hold.date_range.upper)-new Date(hold.date_range.lower))/86400000);
  const total=(Number(hold.nightly_rate)*days).toFixed(2);
  // Sandbox adapter: deterministic success unless failPayment=true is explicitly sent.
  if(req.body?.failPayment===true){await client.query("UPDATE inventory_holds SET status='cancelled' WHERE id=$1",[hold.id]);await client.query('COMMIT');return res.status(402).json({error:{code:'PAYMENT_FAILED',message:'Sandbox payment was declined; hold released'}});}
  const code='TS-'+require('crypto').randomBytes(4).toString('hex').toUpperCase();
  const r=await client.query(`INSERT INTO reservations(hold_id,user_id,room_type_id,confirmation_code,date_range,status,total_amount,currency)
    VALUES($1,$2,$3,$4,$5,'confirmed',$6,$7) RETURNING id,confirmation_code,status,total_amount,currency`,[hold.id,req.user.sub,hold.room_type_id,code,hold.date_range,total,hold.currency]);
  await client.query("UPDATE inventory_holds SET status='confirmed',expires_at=NULL WHERE id=$1",[hold.id]);
  await client.query(`INSERT INTO payments(reservation_id,provider_reference,amount,currency,status) VALUES($1,$2,$3,$4,'succeeded')`,[r.rows[0].id,'SANDBOX-'+code,total,hold.currency]);
  await client.query('COMMIT');
  res.status(201).json({data:r.rows[0],payment:{mode:'sandbox',status:'succeeded'}});
 }catch(e){await client.query('ROLLBACK').catch(()=>{});next(e);}finally{client.release();}
});

app.get('/api/v1/reservations',auth,async(req,res,next)=>{
 try {const q=await pool.query(`SELECT r.id,r.confirmation_code,r.status,r.total_amount,r.currency,lower(r.date_range) check_in,upper(r.date_range) check_out,p.name property_name,rt.name room_name
 FROM reservations r JOIN room_types rt ON rt.id=r.room_type_id JOIN properties p ON p.id=rt.property_id
 WHERE ($1='admin' OR $1='support' OR r.user_id=$2) ORDER BY r.created_at DESC`,[req.user.role,req.user.sub]);res.json({data:q.rows});}catch(e){next(e);}
});
app.post('/api/v1/reservations/:id/cancel',auth,async(req,res,next)=>{
 const c=await pool.connect();
 try{await c.query('BEGIN');const q=await c.query('SELECT * FROM reservations WHERE id=$1 FOR UPDATE',[req.params.id]);
 if(!q.rowCount||(q.rows[0].user_id!==req.user.sub&&!['admin','support'].includes(req.user.role))){await c.query('ROLLBACK');return res.status(404).json({error:{code:'NOT_FOUND',message:'Reservation not found'}});}
 if(q.rows[0].status==='cancelled'){await c.query('ROLLBACK');return res.status(409).json({error:{code:'ALREADY_CANCELLED',message:'Reservation is already cancelled'}});}
 await c.query("UPDATE reservations SET status='cancelled',cancelled_at=now() WHERE id=$1",[req.params.id]);
 await c.query("UPDATE inventory_holds SET status='cancelled' WHERE id=$1",[q.rows[0].hold_id]);
 await c.query("UPDATE payments SET status='refunded' WHERE reservation_id=$1 AND status='succeeded'",[req.params.id]);
 await c.query('COMMIT');res.json({data:{reservationId:req.params.id,status:'cancelled',refund:{mode:'sandbox',status:'refunded'}}});
 }catch(e){await c.query('ROLLBACK').catch(()=>{});next(e);}finally{c.release();}
});
app.post('/api/v1/admin/holds/expire',auth,allow('admin'),async(_req,res,next)=>{
 try{const q=await pool.query("UPDATE inventory_holds SET status='expired' WHERE status='active' AND expires_at<now() RETURNING id");res.json({expiredCount:q.rowCount});}catch(e){next(e);}
});
app.use((err,req,res,_next)=>{
 if(err.name==='ZodError') return res.status(400).json({error:{code:'VALIDATION_ERROR',message:err.issues.map(x=>x.message).join('; ')}});
 console.error(JSON.stringify({level:'error',requestId:req.headers['x-request-id']||null,message:err.message}));
 res.status(500).json({error:{code:'INTERNAL_ERROR',message:'An unexpected error occurred'}});
});
async function seedDevelopmentPasswords(){
  if(process.env.NODE_ENV==='production') return;
  const hash=await bcrypt.hash('TripSphere123!',10);
  await pool.query("UPDATE users SET password_hash=$1 WHERE email = ANY($2::text[])",[hash,['admin@tripsphere.local','traveler@tripsphere.local','manager@tripsphere.local','support@tripsphere.local']]);
}
const server=app.listen(Number(process.env.API_PORT||4000),async()=>{
  try { await seedDevelopmentPasswords(); console.log(`TripSphere API listening on ${process.env.API_PORT||4000}`); }
  catch(e){ console.error('Development demo-account initialization failed:',e.message); }
});
process.on('SIGTERM',()=>server.close(()=>pool.end()));
module.exports={app,server};

const request=require('supertest');
const {app}=require('../src/server');
describe('TripSphere API',()=>{
 test('health endpoint responds',async()=>{const r=await request(app).get('/health');expect([200,503]).toContain(r.status);});
 test('protected reservation endpoint rejects anonymous request',async()=>{const r=await request(app).get('/api/v1/reservations');expect(r.status).toBe(401);});
 test('invalid login payload is rejected',async()=>{const r=await request(app).post('/api/v1/auth/login').send({email:'bad',password:'x'});expect(r.status).toBe(400);});
});

const jwt = require('jsonwebtoken');
function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, process.env.JWT_SECRET || 'local_dev_only_change_me_32_chars_minimum', { expiresIn: '8h' });
}
function auth(req,res,next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'');
  if (!token) return res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Sign in required'}});
  try { req.user = jwt.verify(token, process.env.JWT_SECRET || 'local_dev_only_change_me_32_chars_minimum'); next(); }
  catch { return res.status(401).json({error:{code:'INVALID_TOKEN',message:'Session is invalid or expired'}}); }
}
function allow(...roles) { return (req,res,next) => roles.includes(req.user?.role) ? next() : res.status(403).json({error:{code:'FORBIDDEN',message:'Insufficient permissions'}}); }
module.exports = { signToken, auth, allow };

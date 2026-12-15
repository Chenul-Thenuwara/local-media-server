// Tests sign their own tokens, so they need a known secret, and must never create jwt-secret.txt
process.env.JWT_SECRET = 'secret-for-tests-only';

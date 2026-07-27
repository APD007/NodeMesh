//Values the application reads from the environment at require time. Set before
//any application module is loaded.
process.env.NODE_ENV = "test";
process.env.SIGN_SECRET = "test-signing-secret";
process.env.SALT_ROUNDS = "4"; //Deliberately low: bcrypt cost dominates otherwise.
process.env.EXPIRY = "60";
process.env.FILE_PATH = "./static/uploads";
process.env.PORT = "0";

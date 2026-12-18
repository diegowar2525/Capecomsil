const { Pool } = require("pg");
const config = require("./env");

if (process.env.RENDER === "true" && !process.env.DATABASE_URL) {
    throw new Error("Configure DATABASE_URL con la URL interna de PostgreSQL en Render");
}

const pool = new Pool(process.env.DATABASE_URL ? {
    connectionString: process.env.DATABASE_URL
} : {
    host: config.database.host,
    port: config.database.port,
    database: config.database.name,
    user: config.database.user,
    password: config.database.password
});

pool.on("connect", () => {
    console.log("Conectado a PostgreSQL");
});

pool.on("error", (error) => {
    console.error("Error inesperado en PostgreSQL:", error);
});

module.exports = pool;

const { iniciarRemuneracionesAutomaticas } = require('./jobs/remuneraciones.job');
const { access } = require("node:fs/promises");
const path = require("node:path");
const app = require("./app");
const config = require("./config/env");
const pool = require("./config/database");
const { iniciarLimpiezaFotos } = require("./jobs/limpieza_fotos.job");

const PORT = config.port;

const startServer = async () => {
  try {
    if (process.env.SERVIR_CLIENTE === "true") {
      await access(path.resolve(__dirname, "../../client/dist/index.html"));
    }
    await pool.query("SELECT NOW()");

    console.log("Conexión a PostgreSQL exitosa");

    const server = app.listen(PORT, "0.0.0.0", () => {
      if (process.env.REMUNERACIONES_AUTOMATICAS !== "false") {
        server.once("close", iniciarRemuneracionesAutomaticas());
      }
      const detenerLimpieza = iniciarLimpiezaFotos();
      server.once("close", detenerLimpieza);
      console.log(
        `Servidor disponible en http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error("No se pudo iniciar el servidor:", error);
    await pool.end();
    process.exitCode = 1;
  }
};

startServer();

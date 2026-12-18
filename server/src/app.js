const express = require("express");
const cors = require("cors");
const path = require("node:path");
const authConfig = require("./config/auth");

const routes = require("./routes");
const errorHandler = require("./middlewares/error.middleware");

const app = express();

app.use(cors({
    origin: (origin, callback) => {
        callback(null, Boolean(origin && authConfig.origins.includes(origin)));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "X-CSRF-Protection"]
}));
app.use(express.json());

app.use("/api", routes);
app.use("/api", (req, res) => res.status(404).json({ message: "Ruta no encontrada" }));

if (process.env.SERVIR_CLIENTE === "true") {
    app.use(express.static(path.resolve(__dirname, "../../client/dist"), {
        setHeaders(res, filePath) {
            if (path.basename(filePath) === "index.html") {
                res.setHeader("Cache-Control", "no-cache");
            }
        }
    }));
}

app.use(errorHandler);

module.exports = app;

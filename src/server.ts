import app from "./app";
import config from "./config/env";
import { initDB } from "./config/db";

const main = async () => {
  await initDB();
  app.listen(config.port, () => {
    console.log(`The Express server is running on the port ${config.port}`);
  });
};

main();

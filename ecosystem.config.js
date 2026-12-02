// PM2 — roda o portal (Next) e o worker de envio lado a lado na VPS.
//   pm2 start ecosystem.config.js
module.exports = {
  apps: [
    {
      name: "ticobrei-web",
      script: "npm",
      args: "run start",
      cwd: __dirname,
      env: { NODE_ENV: "production" },
    },
    {
      name: "ticobrei-worker",
      script: "npm",
      args: "run worker",
      cwd: __dirname,
      env: { NODE_ENV: "production" },
    },
  ],
};

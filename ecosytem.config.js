module.exports = {
  apps: [
    {
      name: "bot",
      script: "index.js",
      autorestart: true,
      restart_delay: 3000
    }
  ]
};

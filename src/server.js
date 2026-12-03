const app = require('./app');
const port = Number(process.env.PORT || 3000);

const server = app.listen(port, () => {
  console.log(`Internship API listening at http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    // The process exits after the HTTP server stops accepting connections.
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

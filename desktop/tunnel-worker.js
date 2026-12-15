// Holds the public localtunnel connection. It runs as its own process, started only while
// remote access is on (see remoteAccess.js), because localtunnel keeps retrying in the
// background once started and has no way to cancel: ending the process is what makes
// "off" mean no connection at all.
const localtunnel = require('localtunnel');

const fail = (err) => {
  console.error(err && err.message ? err.message : err);
  process.exit(1); // the app starts a new one after a pause
};

process.on('disconnect', () => process.exit(0)); // the app closed or crashed
process.on('uncaughtException', fail);

localtunnel({ port: Number(process.argv[2]) })
  .then((tunnel) => {
    tunnel.on('error', fail);
    process.send({ url: tunnel.url });
  })
  .catch(fail);

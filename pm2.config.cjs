module.exports = {
  apps : [{
    name   : "vite",
    script : "vite"
  },{
    name   : "server.cjs",
    script : "node --env-file='.env' server.cjs"
  }
]
}

import {triageRoute} from './gemini.js';
// Read the known public assets once. Request data is never used as a filesystem path.
import {createServer} from 'node:http';
import {readFileSync, readdirSync} from 'node:fs';
import {extname} from 'node:path';
import {pathToFileURL} from 'node:url';

const mime = {
  '.js':'text/javascript; charset=utf-8', '.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.woff':'font/woff', '.svg':'image/svg+xml',
  '.txt':'text/plain; charset=utf-8'
};
const files = new Map();
for (const folder of ['', 'assets/']) {
  const root = new URL('./dist/'+folder, import.meta.url);
  for (const file of readdirSync(root, {withFileTypes:true})) {
    const type=mime[extname(file.name)];
    if (!file.isFile() || !type || file.name.startsWith('.')) continue;
    files.set('/'+folder+file.name, {type, body:readFileSync(new URL(file.name,root))});
  }
}
if(process.env.GEMINI_API_KEY){
  const html=files.get("/index.html");
  html.body=Buffer.from(html.body.toString().replace("</head>",'<meta name="triage-api" content="enabled"></head>'));
}
files.set('/',files.get('/index.html'));
files.set('/healthz',{type:mime['.txt'],body:Buffer.from('ok')});

export function handler(req,res) {
  const path=req.url.split('?')[0];
  const headers={
    'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',
    'Permissions-Policy':'camera=(), microphone=(self), geolocation=()',
    'Cache-Control':'no-cache'
  };
  if (path==='/api/triage' && req.method==='POST')return triageRoute(req,res,headers);
  if (!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405,{...headers,Allow:'GET, HEAD'});return res.end();
  }
  const file=files.get(path);
  if (!file) {res.writeHead(404,headers);return res.end();}
  res.writeHead(200,{...headers,'Content-Type':file.type,'Content-Length':file.body.length});
  res.end(req.method==='HEAD'?undefined:file.body);
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const server=createServer({requestTimeout:15000,headersTimeout:10000},handler);
  server.listen(Number(process.env.PORT||8080),'0.0.0.0');
  process.on('SIGTERM',()=>server.close());
}

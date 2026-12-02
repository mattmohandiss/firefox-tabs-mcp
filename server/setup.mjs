import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const token = () => randomBytes(32).toString('base64url');
const config = {host:'127.0.0.1',port:8787,agentToken:token(),devices:{desktop:token(),android:token()}};
writeFileSync('config.local.json',JSON.stringify(config,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log('Created config.local.json (private). Configure your MCP client and each extension using their separate credentials.');

import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { Script } from 'node:vm';

// Single-file release for local review. Requests still use the configured API.
const {output} = await build({
  build: {write:false, modulePreload:false, rollupOptions:{output:{inlineDynamicImports:true}}}
});
const js = output.find(o => o.type === 'chunk').code;
const css = output.find(o => o.fileName.endsWith('.css')).source;
const icon = 'data:image/svg+xml;base64,' + (await readFile('public/loyalink.svg')).toString('base64');
const code = js.replaceAll('/loyalink.svg',icon).replace(/<\/script/gi,'<\\/script');
new Script(code);
const html = (await readFile('index.html','utf8')).replace('/loyalink.svg',icon)
  .replace(/<script .*?<\/script>/,()=>'<style>'+css+'</style>')
  .replace('</body>',()=>'<script type="module">'+code+'</script></body>');
await mkdir('dist',{recursive:true});
await writeFile('dist/Loyalink.html',html);

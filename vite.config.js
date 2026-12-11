import { defineConfig } from 'vite';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

let revision=process.env.TERRA_BUILD_REVISION||'unavailable';
try{
  if(!process.env.TERRA_BUILD_REVISION)revision=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8'}).trim();
}catch{
  // Source archives can be built with TERRA_BUILD_REVISION.
}
const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version;

export default defineConfig({
  base: './',
  define:{__TERRA_VERSION__:JSON.stringify(version),__TERRA_REVISION__:JSON.stringify(revision)},
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
      },
    },
  },
});

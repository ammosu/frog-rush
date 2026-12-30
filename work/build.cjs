const fs=require("fs"),p=require("path");process.chdir(__dirname)
const js=require('esbuild').buildSync({entryPoints:['game.js'],bundle:true,loader:{'.wav':'binary'},minify:true,write:false,target:'es2020'}).outputFiles[0].text
const html=fs.readFileSync('page.html','utf8').replace('TAIPEI',()=>fs.readFileSync('taipei.png').toString('base64')).replace(/TOWN|COAST|MARKET/g,k=>fs.readFileSync(k.toLowerCase()+'.png').toString('base64')).replace('/*GAME*/',()=>js.replaceAll('</script','<\\/script'))
const license=fs.readFileSync('node_modules/three/LICENSE','utf8')
const output=html.replace('<html lang="zh-Hant">',()=>'<html lang="zh-Hant"><!--\n'+license+'\n-->')
fs.mkdirSync('../outputs',{recursive:true})
fs.mkdirSync('../docs',{recursive:true})
fs.writeFileSync('next.html',output);fs.renameSync('next.html','../outputs/FrogRush.html')
// Only revalidate the tiny release pointer. Identical builds can reuse the
// entire cached game, even if the browser has an older copy of index.html.
const css=html.slice(html.indexOf('<style>'),html.indexOf('<body>'))
const body=html.slice(html.indexOf('<body>')+6,html.indexOf('<script>'))
const game='document.head.insertAdjacentHTML("beforeend",'+JSON.stringify(css)+');\n'+
 'document.body.innerHTML='+JSON.stringify(body)+';\n'+js
const id=require('node:crypto').createHash('sha256').update(game).digest('hex').slice(0,16)
fs.writeFileSync('../docs/play.js',game)
fs.writeFileSync('../docs/latest.js','boot("'+id+'")\n')
fs.copyFileSync('entry.html','../docs/index.html')


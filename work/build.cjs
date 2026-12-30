const fs=require("fs"),p=require("path");process.chdir(__dirname)
const js=require('esbuild').buildSync({entryPoints:['game.js'],bundle:true,minify:true,write:false,target:'es2020'}).outputFiles[0].text
const html=fs.readFileSync('page.html','utf8').replace('TAIPEI',()=>fs.readFileSync('taipei.png').toString('base64')).replace(/TOWN|COAST|MARKET/g,k=>fs.readFileSync(k.toLowerCase()+'.png').toString('base64')).replace('/*GAME*/',()=>js.replaceAll('</script','<\\/script'))
const license=fs.readFileSync('node_modules/three/LICENSE','utf8')
const output=html.replace('<html lang="zh-Hant">',()=>'<html lang="zh-Hant"><!--\n'+license+'\n-->')
fs.mkdirSync('../outputs',{recursive:true})
fs.mkdirSync('../docs',{recursive:true})
fs.writeFileSync('next.html',output);fs.renameSync('next.html','../outputs/FrogRush.html')
fs.copyFileSync('../outputs/FrogRush.html','../docs/index.html')


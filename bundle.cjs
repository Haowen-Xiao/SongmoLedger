const fs=require('fs'),es=require('esbuild')
fs.mkdirSync('build/static',{recursive:true})
const js=['panels','projects','flows','documents','smart','safety','assistant','app'].map(k=>fs.readFileSync('assets/'+k+'.js','utf8')).join('\n')
const src=es.transformSync(js,{target:'chrome61',charset:'utf8'}).code
const html=fs.readFileSync('assets/index.html','utf8').replace(/<script src="app.js".*<\/script>/,()=>'<script>\n'+src+'\n</script>')
fs.writeFileSync('build/static/index.html',html.replace('</style>',fs.readFileSync('assets/panels.css','utf8')+fs.readFileSync('assets/projects.css','utf8')+fs.readFileSync('assets/flows.css','utf8')+fs.readFileSync('assets/layout.css','utf8')+'</style>'))
fs.copyFileSync('LICENSE','build/static/LICENSE.txt')

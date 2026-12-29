// Builds the claude.ai copy of the game in .claude/up: photos grouped into 8 script files, the ornament inlined in the stylesheet.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), U = R + '/.claude/up'; fs.mkdirSync(U, { recursive: true });
const ids = fs.readdirSync(R + '/public/photos').map(f => f.slice(0, -5)).sort((a, b) => a - b), first = ['0', '7', '101'], rest = ids.filter(i => !first.includes(i)), g = [first];
for (let i = 0; i < 7; i++) g.push(rest.filter((_, k) => k % 7 === i));
g.forEach((l, i) => { const o = {}; for (const id of l) o[id] = 'data:image/webp;base64,' + fs.readFileSync(`${R}/public/photos/${id}.webp`).toString('base64'); fs.writeFileSync(`${U}/pics${i}.js`, `addPics(${JSON.stringify(o)});\n`); });
let h = fs.readFileSync(R + '/public/index.html', 'utf8');
h = h.replace('<script src="engine.js">', () => `<script>
// Player photos arrive in groups; any picture already on screen is filled in when its group lands.
const PICS={};function addPics(o){Object.assign(PICS,o);fillPics()}
function fillPics(){for(const i of document.querySelectorAll('img[src^="photos/"]')){const p=PICS[i.getAttribute('src').slice(7,-5)];if(p)i.src=p}}
new MutationObserver(fillPics).observe(document,{childList:true,subtree:true});
</script>
<script src="pics0.js"></script>
<script src="engine.js">`).replace(/(<script src="game\.js"><\/script>)/, '$1\n' + [1, 2, 3, 4, 5, 6, 7].map(i => `<script async src="pics${i}.js"></script>`).join('\n'));
fs.writeFileSync(U + '/index.html', h);
const w = 'data:image/svg+xml;base64,' + fs.readFileSync(R + '/public/wheel.svg').toString('base64');
fs.writeFileSync(U + '/style.css', `:root{--wheel:url("${w}")}\n` + fs.readFileSync(R + '/public/style.css', 'utf8').replaceAll('url(wheel.svg)', 'var(--wheel)'));

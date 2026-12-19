// The writing on the pages of a paradox's book, and the marks of the four, as web pages (pages.html, marks.html) in the folder it is
// run from. Pictures of them, 2048 × 2880, are paradox-pages.jpg and paradox-marks.png (paradox.py).
import { writeFileSync } from 'node:fs'
const T = {
  parity: ['奇偶之辩', ['設 n 為奇，則 n + 1 為偶。', '令 1 = 2，則奇即是偶，偶即是奇。', '∀ n ∈ ℕ : n ≡ n + 1 ( mod 1 )', '由是觀之，凡數皆奇，凡數亦皆偶。', '此頁有奇數字，亦有偶數字。', '若此句為真，則其字數為奇；數之，則偶。', '∴ 奇 ⇄ 偶　　Q. E. D.']],
  count: ['一與多之辯', ['取一球，分之為五，重合之，得二球，大小如初。', 'B ≅ B ⊔ B　( Banach · Tarski )', '一尺之棰，日取其半，萬世不竭。', '½ + ¼ + ⅛ + … = 1', '行百步者必先行五十，行五十者必先行二十五。', '故一步未行，而步已無窮。', '∴ 單即是雙，雙即是單。']],
  order: ['大小之辯', ['天下莫大於秋毫之末，而泰山為小。', 'a > b　∧　b > c　⇏　a > c', '拾級而上，四轉而歸其始。', '最小之不可名數，既已名之矣。', '∃ S : | S | < | S |', '大者不大，小者不小；以小制大，以大讓小。', '∴ 大 ⇄ 小']],
  cause: ['因果之辯', ['子返其祖未婚之日，而阻其婚。', 'A ⇒ B ⇒ C ⇒ A', '先有雞乎？先有卵乎？', '果在因前，因在果後，首尾相銜，無始無終。', 'R = { x ∣ x ∉ x }　,　R ∈ R ⟺ R ∉ R', '此句為假。', '∴ 因即是果，果即是因。']],
}
const fig = {
  parity: `<circle cx="100" cy="100" r="88"/><path d="M100 12a44 44 0 0 1 0 88a44 44 0 0 0 0 88a88 88 0 0 0 0-176z" fill="C" stroke="none"/><circle cx="100" cy="56" r="11" fill="C" stroke="none"/><circle cx="100" cy="144" r="11" fill="B" stroke="none"/>`,
  count: `<rect x="26" y="36" width="84" height="118" rx="10" transform="rotate(-10 68 95)"/><rect x="88" y="44" width="84" height="118" rx="10" transform="rotate(10 130 103)" fill="B"/><path d="M130 78l20 26l-20 26l-20-26z" fill="C" stroke="none" transform="rotate(10 130 103)"/><path d="M62 74l16 21l-16 21l-16-21z" fill="C" stroke="none" transform="rotate(-10 68 95)"/>`,
  order: `<path d="M30 40L112 86L30 132M170 68L88 114L170 160" stroke-width="13"/>`,
  cause: `<path d="M100 100C70 40 14 52 14 100S70 160 100 100S186 52 186 100S130 160 100 100z" stroke-width="12"/><path d="M128 44l22 10l-16 20" stroke-width="9"/>`,
}
const svg = (k, c, b, w) => `<svg viewBox="0 0 200 200" width="${w}" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${fig[k].replaceAll('"C"', `"${c}"`).replaceAll('"B"', `"${b}"`)}</svg>`
const page = (k, i) => { const [h, ls] = T[k]; return `<div class="p"><div class="f"><h1>${h}</h1><div class="two"><div class="txt">${ls.concat(ls).slice(0, 9).map((l) => `<p>${l}</p>`).join('')}</div></div><div class="fig">${svg(k, '#3a2415', '#efe2c4', 330)}</div><p class="n">— ${['一', '二', '三', '四'][i]} —</p></div></div>` }
const keys = Object.keys(T)
const css = `*{margin:0;box-sizing:border-box}body{width:2048px}.w{display:grid;grid-template-columns:1024px 1024px}.p{width:1024px;height:1440px;padding:70px}`
writeFileSync('pages.html', `<meta charset=utf8><style>${css}.p{background:#efe2c4;color:#2c1a0e;font-family:'Noto Serif TC','SimSun',serif}.f{border:5px solid #7d4a20;outline:2px solid #7d4a20;outline-offset:8px;height:100%;padding:44px 50px;position:relative}h1{font-size:78px;letter-spacing:.2em;text-align:center;color:#7a1f12;margin-bottom:26px}.txt p{-webkit-text-stroke:.9px #2c1a0e;font-size:35px;line-height:1.72;text-align:justify}.fig{position:absolute;bottom:80px;left:0;right:0;text-align:center}.n{position:absolute;bottom:18px;left:0;right:0;text-align:center;font-size:30px}</style><div class=w>${keys.map(page).join('')}</div>`)
writeFileSync('marks.html', `<meta charset=utf8><style>${css}.p{background:#000;display:flex;align-items:center;justify-content:center}</style><div class=w>${keys.map((k) => `<div class=p>${svg(k, '#fff', '#000', 820)}</div>`).join('')}</div>`)

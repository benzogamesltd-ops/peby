"""Картинка для ссылок в соцсетях: цапля слева, название справа. python3 og.py <адрес локального сайта> <куда сохранить>"""
import asyncio, base64, sys
from playwright.async_api import async_playwright
async def main():
    bg = base64.b64encode(open('out/og_bg.png', 'rb').read()).decode()
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width': 1200, 'height': 630}); await pg.goto(sys.argv[1] + '/404')
        await pg.evaluate("""bg => { document.body.style.padding = 0; document.body.innerHTML = `<div style="width:1200px;height:630px;position:relative;overflow:hidden;background:url(data:image/png;base64,${bg}) 0 0/100% 100%"><div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(74,4,16,0) 36%,rgba(74,4,16,.80) 62%,rgba(74,4,16,.88))"></div>
          <div style="position:absolute;left:560px;right:40px;top:206px;color:#fff"><div style="font:800 57px/1.05 Unbounded;letter-spacing:-.03em">Политическая биржа Беларуси</div><div style="font:700 29px/1.35 Manrope;margin-top:26px">92 человека, 92 токена<br>и один общий рынок</div><div style="font:700 21px Manrope;margin-top:20px;color:#F3C9A0">Все деньги игровые</div></div></div>` }""", bg)
        await pg.evaluate("Promise.all([document.fonts.load('800 57px Unbounded', 'Я'), document.fonts.load('700 29px Manrope', 'Я0')])"); await pg.wait_for_timeout(700)
        await pg.screenshot(path=sys.argv[2], type='jpeg', quality=86); await b.close()
asyncio.run(main())

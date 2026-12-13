#!/usr/bin/env python3
"""将当前微信项目编译为独立的浏览器试选页，仅使用 Python 3 标准库。

在工程根目录运行 python3 preview/build.py [输出文件名]。
这是本项目专用的 WXML 子集编译器，模板和脚本须来自可信的本地项目。
"""
import base64
import json
import mimetypes
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
MINI = PROJECT / 'miniprogram'


def js(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def rpx(css):
    return re.sub(r'(-?(?:\d*\.)?\d+)rpx\b', r'calc(var(--rpx) * \1)', css)


class Wxml(HTMLParser):
    """保留 wx: 属性、嵌套结构和事件名。构建时检查标签闭合。"""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = []
        self.stack = [('root', self.root)]
        self.serial = 0

    def append(self, tag, attrs, body):
        self.serial += 1
        self.stack[-1][1].append((self.serial, tag, attrs, body))

    def handle_starttag(self, tag, attrs):
        children = []
        self.append(tag, dict(attrs), children)
        self.stack.append((tag, children))

    def handle_endtag(self, tag):
        if self.stack[-1][0] != tag:
            raise ValueError(f'WXML 第 {self.getpos()[0]} 行，{self.stack[-1][0]} 与 /{tag} 不匹配')
        self.stack.pop()

    def handle_data(self, data):
        if data.strip():
            self.append('#', {}, data.strip('\t\n\r'))

    def parse(self, source):
        self.feed(source)
        self.close()
        if len(self.stack) != 1:
            raise ValueError(f'WXML 还未闭合的标签 {self.stack[1][0]}')
        return self.root


class Compiler:
    """把模板表达式写为静态 JS。浏览器中不编译、解析或执行用户输入。"""
    def __init__(self):
        self.names = set()

    def value(self, source):
        if source is None:
            return 'true'
        parts = re.split(r'{{(.*?)}}', source, flags=re.S)
        for expr in parts[1::2]:
            bare = re.sub(r"""(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")""", '', expr)
            self.names.update(re.findall(r'(?<![\w$.])[A-Za-z_$][\w$]*', bare))
        if len(parts) == 3 and not parts[0] and not parts[2]:
            return '(' + parts[1] + ')'
        return '+'.join(f'$s({part})' if i % 2 else js(part) for i, part in enumerate(parts))

    def children(self, nodes, keys=()):
        code = []
        i = 0
        while i < len(nodes):
            attr = nodes[i][2]
            if 'wx:elif' in attr or 'wx:else' in attr:
                raise ValueError('孤立的 wx:elif 或 wx:else')
            start = i
            i += 1
            if 'wx:if' in attr:
                while i < len(nodes) and 'wx:elif' in nodes[i][2]:
                    i += 1
                if i < len(nodes) and 'wx:else' in nodes[i][2]:
                    i += 1
            group = 'null'
            for node in reversed(nodes[start:i]):
                group = self.node(node, keys, group)
            code.append(group)
        return '[\n' + ',\n'.join(code) + ']'

    def node(self, node, keys, fallback='null'):
        num, tag, a, body = node
        if 'wx:for' in a:
            it, idx = a.get('wx:for-item', 'item'), a.get('wx:for-index', 'index')
            if not all(re.fullmatch(r'[A-Za-z_$][\w$]*', x) for x in (it, idx)):
                raise ValueError('无效的 wx:for 变量')
            key = a.get('wx:key')
            k = idx if not key else (it if key == '*this' else f'{it}[{js(key)}]')
            local = f'$key{num}'
            attrs = {p: v for p, v in a.items() if p != 'wx:for'}
            child = self.node((num, tag, attrs, body), (*keys, local))
            return f'$for({self.value(a["wx:for"])},({it},{idx})=>{{const {local}={k}??{idx};return {child}}})'

        key = str(num) if not keys else f'$k({num},[{",".join(keys)}])'
        if tag == '#':
            result = f'$text({key},{self.value(body)})'
        elif tag == 'block':
            result = self.children(body, keys)
        else:
            attrs = ','.join(js(p) + ':' + self.value(v) for p, v in a.items() if not p.startswith('wx:'))
            children = self.children(body, keys) if body else '[]'
            result = f'$v({key},{js(tag)},{{{attrs}}},{children})'

        if 'wx:if' in a or 'wx:elif' in a:
            cond = self.value(a.get('wx:if') or a.get('wx:elif'))
            return f'({cond}?{result}:{fallback})'
        return result

    def compile(self, source):
        tree = self.children(Wxml().parse(source))
        names = sorted(self.names.difference('true false null void undefined typeof new this in instanceof NaN Infinity Math Object String Number Array JSON'.split()))
        return 'function $render($data){const {' + ','.join(names) + '}=$data;return ' + tree + ';}'


def build(mini, outfile):
    page = mini / 'pages' / 'store' / 'index'
    css = rpx(page.with_suffix('.wxss').read_text(encoding='utf-8'))
    css = re.sub(r'(?<![.\w-])page(?=\s*[,{])', '#app', css)
    renderer = Compiler().compile(page.with_suffix('.wxml').read_text(encoding='utf-8'))
    data = {}
    raw = (mini / 'data/catalog.js').read_text(encoding='utf-8')
    catalog = json.loads(raw.split('/* LYMEA_JSON_BEGIN */')[1].split('/* LYMEA_JSON_END */')[0])
    if any(p.get('hidden') for p in catalog['products']):
        raise ValueError('源码含隐藏商品。请在商品维护页导入备份后导出顾客文件，避免泄露未上架资料。')
    icons = 'arrow back bag bin cart-on cart check close copy grid-on grid heart-on heart history home-on home info logo minus next plus-dark plus receipt search user-on user'
    allowed = {name + '.png' for name in icons.split()}
    allowed.update('p' + str(p['pic']) + '.jpg' for p in catalog['products'])
    allowed.update('zone-' + z['id'] + '.jpg' for z in catalog['categories'])
    allowed.update(('hero.jpg', 'gel.jpg', 'oil.jpg'))
    for f in sorted((mini / 'assets').iterdir()):
        if f.is_file() and f.name in allowed:
            mime = mimetypes.guess_type(f.name)[0]
            encoded = base64.b64encode(f.read_bytes()).decode('ascii')
            data['/' + f.relative_to(mini).as_posix()] = f'data:{mime};base64,{encoded}'
    factories = []
    for f in [mini / 'data' / fname for fname in ('catalog.js','config.js','store.js','submit.js')] + [page.with_suffix('.js')]:
        module_id = f.relative_to(mini).with_suffix('').as_posix()
        code = 'module.exports = {"apiBase":"","merchant":"","privacyContact":""}\n' if module_id == 'data/config' else f.read_text(encoding='utf-8')
        factories.append(js(module_id) + ':function(module,exports,require){\n' + code + '\n}')
    script = '\n'.join([
        "'use strict';(()=>{",
        'const $assets=' + js(data) + ';',
        'const $modules={' + ','.join(factories) + '};',
        renderer,
        (HERE / 'runtime.js').read_text(encoding='utf-8'),
        '})();',
    ])
    script = re.sub(r'</script', r'<\\/script', script, flags=re.I)
    html = '''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="data:,">
<title>LYMEA 美业选品</title>
<style>
:root{--rpx:calc(min(100vw,460px)/750);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",Arial,sans-serif;color:#202020;-webkit-text-size-adjust:100%}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{height:100%;height:100dvh}
body{margin:0;overflow:hidden;background:#efefed}
#app{width:min(100%,460px);height:100vh;height:100dvh;overflow:hidden;position:relative;margin:0 auto;background:white}
[hidden]{display:none!important}
img{display:block;width:320px;height:240px;-webkit-user-drag:none}
textarea,input,button{font:inherit;color:inherit;border:0;background:none;min-width:0;margin:0;padding:0;appearance:none;border-radius:0}
textarea{resize:none}
input{display:block}
input:focus,textarea:focus{outline:none}
button,[role=button]{cursor:pointer;touch-action:manipulation}
button:focus-visible,[role=button]:focus-visible{outline:2px solid #a93c49;outline-offset:-2px}
.wx-scroll{overflow:auto;overscroll-behavior:contain;scrollbar-width:none;min-height:0;min-width:0}
.wx-scroll::-webkit-scrollbar{display:none}
.wx-swiper{display:block;position:relative;overflow:hidden;touch-action:pan-y;user-select:none}
.wx-slide{display:block;position:absolute;inset:0;width:100%;height:100%}
#notice{position:fixed;left:50%;top:48%;z-index:1900;transform:translate(-50%,-50%);background:rgba(22,21,21,.89);color:white;max-width:min(86vw,396px);padding:13px 20px;font-size:14px;text-align:center;border-radius:10px;pointer-events:none;width:max-content}
#modal{padding:23px 20px 14px;width:min(84%,328px);border:0;border-radius:16px;text-align:center;color:#241e20}
#modal::backdrop{background:rgba(20,12,16,.48)}
#modal h3{margin:0;font-size:17px}
#modal p{margin:10px 0 20px;font-size:14px;line-height:1.55;color:#6b6164;white-space:pre-wrap;overflow-wrap:anywhere}
#modal footer{display:flex;gap:8px}
#modal button{flex:1;background:#f4f3f2;border-radius:22px;font-size:15px;line-height:42px}
#modal #yes{background:#841f38;color:white}
#modal textarea{width:100%;height:150px;overflow:auto;line-height:1.6;font-size:14px;border:1px solid #dfdcdc;padding:8px;margin-bottom:12px;border-radius:6px}
''' + css + '''
</style>
</head>
<body>
<main id="app"></main>
<div role="status" id="notice" hidden></div>
<dialog id="modal" aria-labelledby="modal-title">
<h3 id="modal-title"></h3><p></p><textarea readonly hidden aria-label="待复制清单"></textarea>
<footer><button id="no">取消</button><button id="yes">确定</button></footer>
</dialog>
<script>''' + script + '''</script>
</body></html>'''
    outfile.write_bytes(html.encode('utf-8'))
    print(f'{outfile.resolve()} · {len(data)} 张图片 · {outfile.stat().st_size:,} 字节')


if __name__ == '__main__':
    build(MINI, Path(sys.argv[1]) if len(sys.argv) > 1 else PROJECT.parent / 'LYMEA-preview.html')

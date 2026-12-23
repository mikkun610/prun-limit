# 指値の約定確率

Prosperous Universe（IC1）の指値が期限までに約定する確率と、おすすめの指値を出すページ。

- model.js：計算（日足から正規分布の式を作る）
- data.js：記録の読み込み（data/daily.json と FIO の最新値）
- app.js：画面
- data/daily.json：品ごとの日足 [UTCの通算日, 終値, 高値, 安値, 取引額, 取引数]

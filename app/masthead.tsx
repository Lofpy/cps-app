import { memo, useRef } from 'react';
import { ArrowDown, CircleHelp, X } from 'lucide-react';
import { RANKED_COUNTDOWN_SEC, RANKED_DURATION_MS } from './lib/scores';

export const Masthead = memo(function Masthead() {
  const guide = useRef<HTMLDialogElement>(null);

  return (
    <header>
      <div className="masthead wrap">
        <h1><span className="wordmark">CPS</span>クリック速度測定</h1>
        <nav aria-label="ページ案内">
          <button aria-haspopup="dialog" onClick={() => guide.current?.showModal()}>
            <CircleHelp size={17} />使い方
          </button>
          <a href="#ranking">順位を見る <ArrowDown size={16} /></a>
        </nav>
      </div>
      <dialog ref={guide} aria-labelledby="guide-title">
        <div className="heading">
          <h2 id="guide-title">使い方</h2>
          <button className="close" aria-label="閉じる" onClick={() => guide.current?.close()}>
            <X size={22} />
          </button>
        </div>
        <p>CPS は1秒あたりのクリック数です。黄色いエリアをクリックまたはタップして、そのまま連打してください。</p>
        <dl>
          <dt>練習</dt>
          <dd>時間制限はありません。「停止」を押すと平均CPSが表示されます。</dd>
          <dt>フリープレイ</dt>
          <dd>計測時間は1〜600秒、カウントダウンは0〜10秒で設定できます。</dd>
          <dt>ランキング</dt>
          <dd>{RANKED_COUNTDOWN_SEC}秒のカウントダウン後、{RANKED_DURATION_MS / 1000}秒間の平均CPSを競います。計測後に名前を入れて登録すると、スコアと名前が公開されます。</dd>
        </dl>
        <p>「開始」ボタンから始める場合、ボタンを押した回数は記録に含まれません。</p>
      </dialog>
    </header>
  );
});

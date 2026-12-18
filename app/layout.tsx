import type { Metadata } from "next";
import "@fontsource/barlow-condensed/latin-700-italic.css";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: "/mark.svg" },
  title: "CPS測定アプリ | クリック速度テスト",
  description: "1秒あたりのクリック数を測定。練習とフリープレイで腕を磨き、10秒間のランキングに挑戦しよう。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}

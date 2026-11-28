import type { Metadata } from "next";
import { SoundSets } from "./SoundSets";

export const metadata: Metadata = { title: "اختيار الأصوات" };

/** Internal page: listen to the candidate sound sets and pick one (before phase 1.3). */
export default function SoundsPage() {
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold text-accent-text">اختيار الأصوات</p>
        <h1 className="font-heading text-2xl font-extrabold">أربع مجموعات أصوات</h1>
        <p className="leading-relaxed text-fg-muted">
          اضغط كل زر لتسمعه، أو «جملة كاملة» لتسمع المجموعة كما في الدرس. المجموعات أ وب وج تسجيلات حقيقية لقطع خشبية بترخيص CC0 من Freesound، بعد قصّها وإزالة الصدى وخفض الصوت. والمجموعة د هي الأصوات المولّدة الحالية للمقارنة.
        </p>
      </header>
      <SoundSets />
    </main>
  );
}

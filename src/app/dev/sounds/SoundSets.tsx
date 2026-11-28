"use client";

import { Play } from "lucide-react";

const SOUNDS = [
  { key: "move", label: "نقلة" },
  { key: "capture", label: "أخذ" },
  { key: "check", label: "كش" },
  { key: "success", label: "نجاح" },
  { key: "error", label: "خطأ" },
] as const;

const SETS = [
  {
    id: "a",
    name: "المجموعة أ: خشب قريب",
    about: "نقرة قصيرة متوسطة الدفء، مسجّلة قرب الرقعة. النجاح ماريمبا خشبية، والخطأ نغمة منخفضة.",
    credits: [
      ["النقلة والأخذ والكش: JJTaynos", "https://freesound.org/people/JJTaynos/sounds/733927/"],
      ["النجاح: Rob_Marion", "https://freesound.org/people/Rob_Marion/sounds/542009/"],
      ["الخطأ: Beetlemuse", "https://freesound.org/people/Beetlemuse/sounds/528956/"],
    ],
  },
  {
    id: "b",
    name: "المجموعة ب: خشب ثقيل",
    about: "أعمق وأدفأ صوتًا من الكل، كقطعة ثقيلة على رقعة سميكة. النجاح كاليمبا، والخطأ نغمة هادئة.",
    credits: [
      ["النقلة والأخذ والكش: Amatsuuu", "https://freesound.org/people/Amatsuuu/sounds/629181/"],
      ["النجاح: Qvantor", "https://freesound.org/people/Qvantor/sounds/879789/"],
      ["الخطأ: LaurenPonder", "https://freesound.org/people/LaurenPonder/sounds/635643/"],
    ],
  },
  {
    id: "c",
    name: "المجموعة ج: لوح خفيف",
    about: "أنظف تسجيل وأقصره، نقرة جافة جدًا بلا أي ذيل. الخطأ هنا من أصواتنا المولّدة، لأن التسجيل المرشّح كان طنينًا حادًا.",
    credits: [
      ["النقلة والأخذ والكش: taure", "https://freesound.org/people/taure/sounds/569788/"],
      ["النجاح: Beetlemuse", "https://freesound.org/people/Beetlemuse/sounds/528957/"],
    ],
  },
  {
    id: "d",
    name: "المجموعة د: المولّدة الحالية",
    about: "الأصوات التي تسمعها الآن في الدروس، مولّدة بالكود من نموذج فيزيائي لنقرة خشب. للمقارنة.",
    credits: [],
  },
] as const;

/** A short game-like sequence, to hear the set in context. */
const PHRASE: [string, number][] = [
  ["move", 0],
  ["move", 650],
  ["success", 1150],
  ["move", 1900],
  ["capture", 2550],
  ["check", 3250],
  ["error", 4000],
];

function play(set: string, key: string) {
  const a = new Audio(`/sounds/sets/${set}/${key}.wav`);
  a.volume = 0.7;
  void a.play().catch(() => {});
}

export function SoundSets() {
  return (
    <div className="flex flex-col gap-4">
      {SETS.map((s) => (
        <section key={s.id} className="card flex flex-col gap-3 p-4">
          <h2 className="font-heading text-lg font-bold">{s.name}</h2>
          <p className="text-[15px] leading-relaxed text-fg-muted">{s.about}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {SOUNDS.map((snd) => (
              <button key={snd.key} type="button" className="btn btn-secondary btn-sm" onClick={() => play(s.id, snd.key)}>
                <Play className="size-4" aria-hidden="true" />
                {snd.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary" onClick={() => PHRASE.forEach(([k, at]) => window.setTimeout(() => play(s.id, k), at))}>
            جملة كاملة
          </button>
          {s.credits.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm text-fg-muted">
              {s.credits.map(([label, href]) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
                    {label}
                  </a>{" "}
                  (CC0)
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

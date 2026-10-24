// 영어 팩 보충 (pack-progress "팩마다 이해 확인·심화 더"): 본문으로 만든 내신형 문제를 각 팩 JSON 끝에 붙인다.
// 이해 확인 = 어휘·구문 뜻, 심화 = 순서 배열 · 문장 삽입 · 어법 네모 · 함축/지칭 · 요약문. 해설은 보기마다.
// 다시 돌려도 같은 문제는 한 번만 (source가 "보충 · "로 시작하는 문제를 먼저 지우고 다시 붙임).
// node tools/packs/add-en-supplement.cjs <repo>
const fs = require("fs");
const path = require("path");

const C = "①②③④⑤";
const ORDER = ["(A) – (C) – (B)", "(B) – (A) – (C)", "(B) – (C) – (A)", "(C) – (A) – (B)", "(C) – (B) – (A)"];
/** 객관식: why[i] = 보기 i가 맞거나 틀린 이유 (전부 씀) */
const Q = (src, prompt, choices, answer, lead, why) => ({
  type: "choice",
  prompt,
  choices,
  answer,
  explanation: `정답 ${C[answer]} ${choices[answer]}\n${lead}\n${why.map((w, i) => `• ${C[i]} ${i === answer ? "○" : "✗"} ${w}`).join("\n")}`,
  source: `보충 · ${src}`,
});
const OX = (src, prompt, answer, why) => ({ type: "ox", prompt, answer, explanation: `${answer ? "○" : "✗"} ${why}`, source: `보충 · ${src}` });

const PACKS = {
  "l3-1": {
    checks: [
      Q("l3-1 어휘", "'The Monuments Men persuaded the Allied forces not to bomb areas with museums.'에서 persuaded ~ not to bomb의 뜻으로 알맞은 것은?", ["폭격하라고 설득했다", "폭격하지 않도록 설득했다", "폭격했는지 물어봤다", "폭격을 멈출 수 없었다", "폭격한 것을 사과했다"], 1,
        "persuade + 목적어 + to부정사 = (목적어)가 ~하도록 설득하다. to 앞의 not이 부정사를 부정하므로 '폭격하지 않도록'.", ["not이 있어서 반대 뜻", "persuade A not to B = A가 B하지 않도록 설득하다", "ask whether가 아님", "설득에 성공했는지는 이 문장에 없음", "apologize의 뜻이 아님"]),
      OX("l3-1 지칭", "'It wasn’t long before their role expanded.'의 their는 연합군(the Allied forces)을 가리킨다.", false, "their = 모뉴먼츠 맨. 앞 문장들의 주어(The Monuments Men / They)가 계속 이어지고, 역할이 '파괴 방지 → 보물 찾기'로 넓어진 것도 모뉴먼츠 맨이다."),
      Q("l3-1 어휘", "'before they retreated from an area'에서 retreated의 뜻으로 알맞은 것은?", ["후퇴했다", "공격했다", "점령했다", "복원했다", "자원했다"], 0,
        "retreat = (군대가) 물러나다, 후퇴하다. 히틀러는 독일군이 한 지역에서 물러나기 전에 연합군에게 쓸모 있는 것을 다 없애라고 했다.", ["retreat = 후퇴하다", "attack", "occupy", "restore (본문 앞부분의 restore damaged architecture)", "volunteer"]),
      OX("l3-1 구문", "'Their search has since been called “the greatest treasure hunt in history.”'는 '그 후로 지금까지 그렇게 불려 왔다'는 뜻이라 현재완료 수동태를 썼다.", true, "has been called = 현재완료(과거부터 지금까지) + 수동태(불리다). since는 부사로 '그 후로'."),
    ],
    deep: [
      Q("l3-1 순서 배열", "주어진 문장 다음에 이어질 글의 순서로 가장 알맞은 것은?\nWhen the MFAA was first formed, its main goal was to prevent the destruction of cultural landmarks.\n(A) It wasn’t long before their role expanded. During the war, the Nazis had been stealing works of art and other cultural treasures from countries across Europe.\n(B) The Monuments Men persuaded the Allied forces not to bomb areas with museums, churches, or other culturally significant buildings. They also visited areas that had already been destroyed to restore damaged architecture and works of art.\n(C) They hid these treasures in places like castles, mines, and caves. When the Monuments Men learned about this, they started looking for the stolen treasures.", ORDER, 1,
        "주어진 문장(처음 목표 = 파괴 막기) → (B) 그 목표를 위해 한 일(폭격 막기·복원) → (A) 역할이 넓어짐 + 나치가 훔치고 있었음 → (C) these treasures(= (A)의 훔친 보물)를 숨김 → 찾기 시작.",
        ["(A)의 'role expanded'는 처음 목표를 실행한 (B) 뒤에 와야 자연스럽다", "(B) 처음 목표의 실행 → (A) 역할 확대 → (C) these treasures가 (A)의 보물을 받음", "(C)의 these treasures가 가리킬 '훔친 보물'이 (A)보다 먼저 나와 버림", "(C)가 처음이면 these treasures가 가리킬 말이 없다", "(C)가 처음이면 these treasures가 가리킬 말이 없다"]),
      Q("l3-1 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nThey hid these treasures in places like castles, mines, and caves.\n( ① ) It wasn’t long before their role expanded. ( ② ) During the war, the Nazis had been stealing works of art and other cultural treasures from countries across Europe. ( ③ ) When the Monuments Men learned about this, they started looking for the stolen treasures. ( ④ ) Their search has since been called “the greatest treasure hunt in history.” ( ⑤ ) When Germany began to lose the war, the stolen objects came under threat.", ["①", "②", "③", "④", "⑤"], 2,
        "주어진 문장의 They = 나치, these treasures = 나치가 훔친 예술품·문화재. 훔쳤다는 문장 바로 뒤(③)에 와야 하고, 그 다음 문장의 'learned about this'의 this가 '숨긴 일'을 받는다.",
        ["아직 나치·보물이 나오기 전이라 They·these treasures가 가리킬 말이 없다", "역할 확대 문장과 나치가 훔친 문장 사이 — these treasures가 아직 안 나옴", "훔친 보물 문장 뒤 → 숨김 → 'this'를 알게 되어 수색 시작", "이미 수색을 시작한 뒤라 '숨겼다'가 늦게 나옴", "수색 이야기와 독일 패전 사이 — 흐름이 끊김"]),
      Q("l3-1 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\nDuring World War II, there was a group of people who (A) [risked / risking] everything to protect priceless works of art from ruin. … The Monuments Men persuaded the Allied forces (B) [not to bomb / to not bombing] areas with museums. … Their search has since (C) [called / been called] “the greatest treasure hunt in history.”", ["risked – not to bomb – called", "risked – not to bomb – been called", "risked – to not bombing – been called", "risking – not to bomb – called", "risking – to not bombing – been called"], 1,
        "(A) 관계대명사 who 뒤에는 동사가 와야 한다 → risked. (B) persuade + 목적어 + to부정사, 부정은 not을 to 앞에 → not to bomb. (C) 수색이 '불리는' 것이므로 수동 → has been called.",
        ["(C) 수색은 부르는 주체가 아니라 불리는 대상 → been called", "who risked · not to bomb · has been called 모두 맞음", "(B) to 뒤에는 동사원형 — to not bombing ✗", "(A) who 뒤에 동사가 필요 — risking ✗", "(A)·(B) 둘 다 틀림"]),
      Q("l3-1 지칭", "밑줄 친 this가 가리키는 것으로 가장 알맞은 것은?\nHitler ordered his forces to destroy everything that could be useful to the Allied armies before they retreated from an area. Some Nazi leaders believed that this included not just military and industrial equipment but everything of value—even the stolen works of art.", ["연합군이 박물관 지역을 폭격하지 않는 것", "나치가 예술품을 성과 광산에 숨긴 것", "후퇴하기 전에 연합군에게 유용할 모든 것을 파괴하라는 명령", "모뉴먼츠 맨의 보물 수색", "독일이 전쟁에서 지기 시작한 것"], 2,
        "this는 바로 앞 문장의 '히틀러의 명령(연합군에게 유용할 수 있는 모든 것을 파괴하라)'. 일부 나치 지도자는 그 '모든 것'에 장비뿐 아니라 훔친 예술품까지 들어간다고 믿었다.",
        ["폭격을 막은 건 모뉴먼츠 맨의 처음 일 — 이 문단과 무관", "숨긴 일은 앞 문단 이야기", "'this included ~ everything of value' — 파괴 대상에 무엇이 들어가는가 = 히틀러의 명령", "수색은 명령의 내용이 아님", "패전은 배경일 뿐, 무엇을 '포함'하는 대상이 아님"]),
      Q("l3-1 요약문", "다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 알맞은 것은?\n[3과 ① 본문 전체]\n→ During World War II, the Monuments Men, who were ___(A)___ rather than soldiers, first tried to ___(B)___ cultural landmarks and later searched for treasures stolen by the Nazis.", ["trained fighters – destroy", "scholars and experts – protect", "scholars and experts – bomb", "trained fighters – protect", "local miners – restore"], 1,
        "They were not trained soldiers but scholars and experts → (A) scholars and experts. 처음 목표 = to prevent the destruction of cultural landmarks → (B) protect.",
        ["둘 다 반대 — 군인이 아니었고, 파괴를 막으려 했다", "학자·전문가 / 문화 명소 보호", "(B) 폭격을 막으려 했지 폭격하려 한 게 아님", "(A) 훈련된 군인이 아니었다", "광부는 3과 ②(알타우제)에 나오는 사람들"]),
    ],
  },
  "l3-2": {
    checks: [
      Q("l3-2 어휘", "'while the small explosions sealed off the entrances'에서 sealed off의 뜻으로 알맞은 것은?", ["(입구를) 막아 버렸다", "(입구를) 넓혔다", "(입구를) 찾아냈다", "(입구를) 꾸몄다", "(입구를) 지켰다"], 0,
        "seal off = 봉쇄하다, 막다. 작은 폭발로 입구만 막혀서 나치 지도자는 다 파괴된 줄 알았다.", ["seal off = 막다·봉쇄하다", "widen", "find", "decorate", "guard"]),
      OX("l3-2 어휘", "'came up with a plan to protect their livelihood'의 livelihood는 '생계(먹고사는 수단)'라는 뜻이다.", true, "livelihood = 생계. 광부들에게 광산은 일터라서, 광산이 폭파되면 먹고살 길이 없어진다 — 그래서 큰 폭발물을 치웠다."),
      OX("l3-2 어휘", "'With insufficient packing supplies'는 포장 재료가 넉넉했다는 뜻이다.", false, "insufficient = 불충분한(in- = 부정 + sufficient 충분한). 포장 재료가 모자랐고 트럭도 몇 대뿐이라 운송이 불가능해 보였다."),
      Q("l3-2 구문", "'they must have been amazed to see what was inside'에서 must have been amazed의 의미로 가장 알맞은 것은?", ["놀라야만 했다", "놀랐음에 틀림없다", "놀랐을 리가 없다", "놀랐어야 했는데 그러지 않았다", "앞으로 놀랄 것이다"], 1,
        "must have p.p. = ~했음에 틀림없다(과거 일에 대한 강한 추측). 수천 점의 귀한 작품을 보고 분명히 놀랐을 것이라는 글쓴이의 추측.", ["의무(had to)가 아님", "must have p.p. = 과거의 강한 추측", "can’t have p.p.의 뜻", "should have p.p.의 뜻", "미래가 아님"]),
    ],
    deep: [
      Q("l3-2 순서 배열", "주어진 글 다음에 이어질 글의 순서로 가장 알맞은 것은?\nUpon discovering its location, some of the Monuments Men rushed to the mines. They hoped to recover everything before it was too late.\n(A) Luckily, some local miners found the explosives in the mines and came up with a plan to protect their livelihood. They secretly removed the large explosives and put smaller ones at the entrances.\n(B) Meanwhile, the Nazi leader who was in charge of the area tried to destroy everything by setting off large explosives inside the mines. This could have been disastrous.\n(C) Once they went off, the Nazi leader believed that everything was destroyed. However, while the small explosions sealed off the entrances, they left the rest of the mines and the works of art unharmed.", ORDER, 1,
        "모뉴먼츠 맨이 서둘러 감 → (B) Meanwhile(그사이) 나치 지도자가 큰 폭발물로 다 없애려 함 → (A) Luckily 광부들이 큰 폭발물을 치우고 작은 것을 입구에 → (C) they(= 작은 폭발물)가 터짐, 입구만 막힘.",
        ["(A)의 the explosives가 (B)보다 먼저 나오면 무슨 폭발물인지 모름", "(B) 위기 → (A) 다행히 광부들의 계획 → (C) 작은 폭발물이 터진 결과", "(C)의 they가 가리킬 smaller ones가 (A)에 있으므로 (A)가 먼저", "(C)가 처음이면 they가 가리킬 말이 없다", "(C)가 처음이면 they가 가리킬 말이 없다"]),
      Q("l3-2 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nNot only that, but food was in short supply.\nThe Monuments Men thought it would take about one year to transport everything they found to a safe location. ( ① ) However, because control of the area was going to change at the end of the war, they would have access to the mines for just two months. ( ② ) With insufficient packing supplies and only a few trucks, the transporting mission seemed impossible. ( ③ ) Even without eating proper meals, they worked up to twenty hours a day. ( ④ ) They used coats and gas masks as packing materials and did everything they could to accomplish this vital mission in time. ( ⑤ )", ["①", "②", "③", "④", "⑤"], 2,
        "Not only that(그뿐 아니라) = 앞에 나온 어려움에 하나를 더한다. 포장 재료·트럭 부족(②~③ 사이 문장) 뒤에 '식량도 부족'이 오고, 바로 뒤 '제대로 먹지도 못하면서'가 식량 부족을 받는다.",
        ["아직 어려움이 나오기 전 — 1년 예상 다음엔 '두 달뿐'이 와야 함", "두 달뿐 다음, 포장 재료 부족보다 먼저 — 'Not only that'이 받을 어려움 목록이 아직 덜 나옴", "재료·트럭 부족 → 그뿐 아니라 식량 부족 → 제대로 못 먹고 20시간 일함", "이미 '제대로 못 먹고'가 나온 뒤라 식량 부족이 늦음", "임무를 해내려 애쓴 뒤 — 결론 앞이라 흐름이 끊김"]),
      Q("l3-2 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\n(A) [Upon discovering / Upon discovered] its location, some of the Monuments Men rushed to the mines. … This could have (B) [been / be] disastrous. … the small explosions sealed off the entrances, but they left the rest of the mines and the works of art (C) [unharmed / unharming].", ["discovering – been – unharmed", "discovering – be – unharmed", "discovering – been – unharming", "discovered – been – unharmed", "discovered – be – unharming"], 0,
        "(A) 전치사 upon 뒤에는 동명사 → discovering(~하자마자). (B) could have p.p. = ~할 수도 있었다(실제로는 아님) → been. (C) leave + 목적어 + 형용사/분사: 작품이 '해를 입지 않은' 상태 → unharmed.",
        ["upon -ing · could have been · leave O unharmed 모두 맞음", "(B) could have 뒤에는 p.p. — be ✗", "(C) 작품은 해를 '입지 않은' 상태 — unharming ✗", "(A) 전치사 뒤에는 동명사 — discovered ✗", "(A)(B)(C) 모두 틀림"]),
      Q("l3-2 함축", "밑줄 친 'This could have been disastrous.'가 뜻하는 바로 가장 알맞은 것은?", ["실제로 큰 재앙이 일어났다.", "그대로 됐다면 재앙이었겠지만 실제로는 일어나지 않았다.", "애초에 재앙이 일어날 가능성은 없었다.", "앞으로 재앙이 일어날 것이다.", "재앙이 일어났는지 아무도 모른다."], 1,
        "could have p.p. = 과거에 그럴 수도 있었지만 실제로는 그렇지 않았다. 바로 뒤 'Luckily, some local miners …'가 재앙을 막았다는 것을 보여 준다.",
        ["다음 문장 Luckily 이하로 막혔다", "could have been = 그럴 수도 있었다(실제로는 아님)", "큰 폭발물이 있었으니 가능성은 컸다", "과거 일에 대한 말 — 미래 아님", "작품이 무사했다는 것이 본문에 나온다"]),
      Q("l3-2 요약문", "다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 알맞은 것은?\n[3과 ② 본문 전체]\n→ Thanks to the local miners who ___(A)___ the large explosives, the artworks in Altaussee survived, and the Monuments Men moved them in just ___(B)___ despite poor conditions.", ["removed – two months", "set off – one year", "removed – one year", "hid – two months", "set off – two months"], 0,
        "광부들이 큰 폭발물을 몰래 치웠다(removed) → 작품이 살아남음. 1년 걸릴 줄 알았지만 접근할 수 있는 기간은 두 달뿐(two months)이었고, 그 안에 해냈다.",
        ["치웠다 / 두 달", "(A) 터뜨린 건 나치 지도자의 계획, (B) 1년은 예상일 뿐", "(B) 1년은 예상, 실제 기간은 두 달", "(A) 광부들은 폭발물을 숨긴 게 아니라 치우고 작은 것으로 바꿨다", "(A) 큰 폭발물을 터뜨렸다면 작품이 다 사라졌다"]),
    ],
  },
  "l3-3": {
    checks: [
      Q("l3-3 어휘", "'returned more than five million works of art … to their places of origin'에서 places of origin의 뜻으로 알맞은 것은?", ["원래 있던 곳", "새로 지은 박물관", "전쟁터", "나치의 창고", "연합군 본부"], 0,
        "origin = 기원·출처. places of origin = 그 작품들이 원래 있던 곳(도난당한 곳). 모뉴먼츠 맨은 어디서 훔쳐 왔는지 밝혀내서 돌려보냈다.", ["origin = 원래 나온 곳", "새 박물관으로 옮긴 게 아니라 '돌려보냈다'", "전쟁터가 아님", "나치가 숨긴 곳에서 꺼내 원래 자리로", "연합군 본부가 아님"]),
      OX("l3-3 구문", "'Without this determined group, the search for stolen works of art might never have begun.'은 '이 단체가 없었다면 수색이 시작되지 않았을지도 모른다'는 뜻의 가정법 과거완료이다.", true, "Without ~ = If it had not been for ~(~이 없었다면). 뒤의 might have p.p.가 과거 사실의 반대를 상상하는 가정법 과거완료 — 실제로는 이 단체가 있었고 수색이 시작되었다."),
      OX("l3-3 구문", "'It is worth remembering the Monuments Men’s contribution'은 '모뉴먼츠 맨의 공헌은 기억할 가치가 있다'는 뜻이다.", true, "be worth -ing = ~할 가치가 있다. worth 뒤에는 동명사가 온다(to remember ✗)."),
      Q("l3-3 어휘", "'making mother-tongue resources more accessible'에서 mother-tongue resources의 뜻으로 알맞은 것은?", ["모국어로 된 자료", "엄마가 만든 자료", "외국어 교재", "번역 프로그램", "영어로 된 자료"], 0,
        "mother tongue = 모국어(태어나서 처음 배운 말). Wikitongues는 사라질 위기의 언어로 된 자료를 사람들이 더 쉽게 쓸 수 있게 만든다.", ["mother tongue = 모국어", "글자 그대로의 '엄마'가 아님", "외국어가 아니라 그 언어를 쓰는 사람들의 모국어", "번역 프로그램 이야기는 본문에 없음", "영어 자료가 아니라 소멸 위기 언어의 자료"]),
    ],
    deep: [
      Q("l3-3 순서 배열", "주어진 문장 다음에 이어질 글의 순서로 가장 알맞은 것은?\nThe efforts of the Monuments Men did not end with the war.\n(A) Not everything that was stolen by the Nazis has been found, but what the Monuments Men accomplished is truly amazing. Without this determined group, the search for stolen works of art might never have begun.\n(B) For several years, they continued the work of recovering cultural treasures and identifying where they had been stolen from.\n(C) In the end, the Monuments Men returned more than five million works of art and objects of cultural importance to their places of origin.", ORDER, 2,
        "전쟁 뒤에도 끝나지 않음 → (B) 몇 년 동안 되찾고 출처를 밝히는 일을 계속함 → (C) 결국(In the end) 500만 점 넘게 돌려보냄 → (A) 다 찾지는 못했지만 해낸 일은 놀랍다(평가).",
        ["(A)의 평가가 실제로 한 일(B·C)보다 먼저 나오면 어색", "(A) 평가가 (C)의 '결국 돌려보냄'보다 먼저 나옴", "(B) 계속한 일 → (C) In the end 결과 → (A) 평가", "(C) In the end가 첫 문장 바로 뒤면 과정 없이 결과부터", "(C) 결과 → (B) 과정 순서가 거꾸로"]),
      Q("l3-3 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nThis would be a great loss because language plays a big role in connecting people’s identity to their culture.\nDid you know that there are over 7,000 languages currently being used around the world? ( ① ) Most of these languages are spoken by very small groups of people, and half of them could disappear within the next generation. ( ② ) This is why some organizations work to preserve them. ( ③ ) For example, a nonprofit organization called Wikitongues has set the goal of preserving all languages that are in danger of being lost. ( ④ ) The organization works to achieve this by recording videos of individuals speaking these languages and making mother-tongue resources more accessible. ( ⑤ )", ["①", "②", "③", "④", "⑤"], 1,
        "주어진 문장의 This = '절반의 언어가 다음 세대 안에 사라질 수 있다'는 것. 그 바로 뒤(②)에 '큰 손실'이 오고, 다음 문장 'This is why(그래서) 보존하려 한다'가 손실을 이유로 받는다.",
        ["아직 사라진다는 말이 없어 '손실'이 가리킬 것이 없음", "사라질 수 있음 → 큰 손실(이유: 언어와 정체성) → 그래서 보존 노력", "'This is why'가 이미 보존 이유를 말한 뒤라 늦음", "예시(Wikitongues) 한가운데 — 흐름이 끊김", "방법 설명 뒤 — 손실 이야기가 너무 늦음"]),
      Q("l3-3 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\nWhat the Monuments Men accomplished (A) [is / are] truly amazing. … countless historical and cultural landmarks would have (B) [been lost / lost] forever due to the destruction of war. It is worth (C) [remembering / to remember] the Monuments Men’s contribution to the preservation of cultural heritage.", ["is – been lost – remembering", "is – lost – remembering", "is – been lost – to remember", "are – been lost – remembering", "are – lost – to remember"], 0,
        "(A) what절이 주어면 단수 취급 → is. (B) 명소는 '잃어지는' 대상 → would have been lost(수동). (C) be worth -ing → remembering.",
        ["what절 단수 · 수동 · worth -ing 모두 맞음", "(B) 명소가 무엇을 잃는 게 아니라 '사라지는' 것 — 수동", "(C) worth 뒤에는 동명사", "(A) what절 주어는 단수 — are ✗", "(A)(B)(C) 모두 틀림"]),
      Q("l3-3 함축", "밑줄 친 문장이 뜻하는 바로 가장 알맞은 것은?\nIn addition, countless historical and cultural landmarks would have been lost forever due to the destruction of war.", ["실제로 수많은 명소가 전쟁으로 영원히 사라졌다.", "모뉴먼츠 맨이 있었기에 수많은 명소가 사라지지 않았다.", "앞으로 전쟁이 나면 명소가 사라질 것이다.", "전쟁은 명소를 하나도 파괴하지 않았다.", "모뉴먼츠 맨이 오히려 명소를 파괴했다."], 1,
        "would have been p.p. = (그렇지 않았다면) ~되었을 것이다 — 앞 문장 'Without this determined group'의 가정이 이어진다. 실제로는 모뉴먼츠 맨 덕분에 많은 명소가 남았다(뒤 문장 Thanks to their efforts …).",
        ["가정법 — 실제로는 남아 있다", "'그들이 없었다면 사라졌을 것' = 그들 덕분에 남았다", "미래 예측이 아님", "전쟁으로 파괴된 곳은 있었다 — 그들이 복원했다", "그들은 보호·복원했다"]),
      Q("l3-3 제목", "Culture Notes 글(사라지는 언어)의 제목으로 가장 알맞은 것은?", ["How to Learn 7,000 Languages", "Why and How Endangered Languages Are Being Preserved", "The Danger of Speaking Too Many Languages", "Making Videos Just for Fun", "Languages Spoken by Large Groups"], 1,
        "언어 절반이 사라질 수 있음 → 언어는 정체성과 문화를 잇기 때문에 큰 손실 → 그래서 Wikitongues 같은 단체가 영상 기록·모국어 자료로 보존한다 = 왜, 어떻게 보존하는가.",
        ["언어를 배우는 방법이 아님", "왜(정체성·문화) + 어떻게(영상 기록·자료) 보존하는지", "여러 언어를 말하는 게 위험하다는 말은 없음", "영상은 보존 수단 — 재미로 찍는 게 아님", "대부분 아주 작은 집단이 쓰는 언어"]),
    ],
  },
  "l4-1": {
    checks: [
      Q("l4-1 어휘", "'using a computer mouse … with your left hand would be awkward'에서 awkward의 뜻으로 알맞은 것은?", ["어색하고 불편한", "아주 쉬운", "재미있는", "위험한", "비싼"], 0,
        "awkward = 어색한, 다루기 불편한. 오른손잡이가 왼손으로 마우스를 쓰면 서툴고 시간이 오래 걸린다.", ["awkward = 어색한·불편한", "반대", "funny/interesting", "dangerous", "expensive"]),
      OX("l4-1 내용", "'this is a minor challenge compared to what some of us face on the Internet'은 팔을 다쳐 생기는 불편이 일부 사람들이 인터넷에서 겪는 어려움보다 작다는 뜻이다.", true, "minor = 작은, compared to = ~에 비하면. 장애가 있는 사람들에게 많은 웹사이트는 거의 쓸 수 없을 만큼 어렵다."),
      OX("l4-1 내용", "스크린 리더는 웹사이트의 이미지도 그대로 읽어 준다.", false, "these programs cannot “read” images — 스크린 리더는 글자만 소리 내어 읽는다. 그래서 이미지를 글로 설명한 대체 텍스트(alt text)가 필요하다."),
      Q("l4-1 어휘", "'Alt text is a brief description of non-textual information.'에서 non-textual information의 뜻으로 알맞은 것은?", ["글자가 아닌 정보(이미지 등)", "글자로 된 정보", "틀린 정보", "비밀 정보", "긴 글"], 0,
        "non- = 아닌, textual = 글자의. 이미지처럼 글자가 아닌 정보를 짧게(brief) 글로 설명한 것이 대체 텍스트.", ["non-textual = 글자가 아닌", "반대", "wrong이 아님", "secret이 아님", "brief(짧은) 설명"]),
    ],
    deep: [
      Q("l4-1 순서 배열", "주어진 문장 다음에 이어질 글의 순서로 가장 알맞은 것은?\nImagine you have fallen down and broken your right arm.\n(A) There are some things that would be difficult to do with your injured arm. For example, you might not be able to carry heavy boxes or ride your bike.\n(B) However, this is a minor challenge compared to what some of us face on the Internet. For people with certain disabilities, many websites can be nearly impossible to use.\n(C) What about accessing the Internet? If you are right-handed, using a computer mouse or touchscreen with your left hand would be awkward and take a lot of time.", ORDER, 0,
        "팔이 부러졌다고 상상 → (A) 다친 팔로 하기 어려운 일들(일상) → (C) 그럼 인터넷은?(왼손 마우스는 불편) → (B) However, 그건(this = 왼손 마우스의 불편) 장애인이 겪는 어려움에 비하면 작다.",
        ["(A) 일상의 어려움 → (C) 인터넷은? → (B) this = (C)의 불편", "(B)의 this가 가리킬 '인터넷 사용의 불편'이 아직 없음", "(B)가 (C)보다 먼저라 this가 가리킬 말이 없음", "(C) What about ~?(그럼 ~는?)은 앞에 다른 예가 나온 뒤에 온다", "(C)가 (A)보다 먼저라 What about의 비교 대상이 없음"]),
      Q("l4-1 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nHowever, these programs cannot “read” images.\nThis is a problem for users with visual disabilities. ( ① ) When they go on a website, they often use programs called “screen readers,” which read online text aloud. ( ② ) Accessible websites solve this problem by providing alternative text, also known as “alt text.” ( ③ ) Alt text is a brief description of non-textual information. ( ④ ) For instance, if an image shows a group of students, its alt text would explain how many students are in the image and what they are doing. ( ⑤ ) Screen readers can detect this alt text and read it aloud.", ["①", "②", "③", "④", "⑤"], 1,
        "these programs = 바로 앞의 screen readers. '글을 읽어 준다 → 그러나 이미지는 못 읽는다(②) → 이 문제를 대체 텍스트로 해결'로 이어진다.",
        ["아직 스크린 리더가 나오기 전이라 these programs가 가리킬 말이 없음", "스크린 리더 소개 → 그러나 이미지는 못 읽음 → this problem 해결", "이미 '이 문제를 해결'한 뒤라 늦음", "대체 텍스트 정의 한가운데 — 흐름이 끊김", "'읽어 줄 수 있다'는 결론 바로 앞이라 모순"]),
      Q("l4-1 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\nUsing a computer mouse with your left hand would be awkward and (A) [take / takes] a lot of time. … they often use programs called “screen readers,” (B) [which / that] read online text aloud. … Web accessibility is the practice of making sure that websites can (C) [be used / use] by everyone.", ["take – which – be used", "take – that – be used", "takes – which – use", "takes – that – be used", "take – which – use"], 0,
        "(A) would be와 and로 나란히 → would take → 원형 take. (B) 콤마 뒤 계속적 용법에는 that을 못 쓴다 → which. (C) 웹사이트는 '사용되는' 대상 → can be used.",
        ["would (be … and) take · , which · can be used 모두 맞음", "(B) 콤마 뒤에 that ✗", "(A) would 뒤라 원형 / (C) 수동이어야 함", "(A) takes ✗ / (B) that ✗", "(C) 웹사이트가 무엇을 쓰는 게 아니라 쓰이는 것"]),
      Q("l4-1 빈칸", "빈칸에 들어갈 말로 가장 알맞은 것은?\nWhen people with visual disabilities go on a website, they often use screen readers, which read online text aloud. However, these programs cannot “read” images. Accessible websites solve this problem by providing ________.", ["bigger images", "alternative text", "faster screen readers", "fewer pictures", "a left-handed mouse"], 1,
        "이미지를 못 읽는 문제를 → 이미지를 글로 설명한 대체 텍스트(alternative text, alt text)로 해결한다. 스크린 리더가 그 글을 읽어 준다.",
        ["이미지를 키워도 스크린 리더는 못 읽는다", "alt text = 이미지를 설명한 짧은 글", "속도는 문제가 아님", "그림을 줄이는 게 아니라 설명을 단다", "마우스는 팔 다친 예시 이야기"]),
      Q("l4-1 요약문", "다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 알맞은 것은?\n[4과 ① 본문 전체]\n→ Web accessibility means making websites usable by ___(A)___, and alt text helps people with ___(B)___ disabilities access information in images.", ["everyone – visual", "experts – visual", "everyone – hearing", "right-handed people – physical", "developers – hearing"], 0,
        "websites can be used by everyone, including people with disabilities → (A) everyone. alt text ensures that people with visual disabilities can access more of the information → (B) visual.",
        ["모든 사람 / 시각", "(A) 전문가만이 아니라 모든 사람", "(B) 이미지를 못 보는 건 시각 장애 — 청각은 4과 ②의 자막 이야기", "(A) 오른손잡이는 예시일 뿐", "(A)(B) 모두 다름"]),
    ],
  },
  "l4-2": {
    checks: [
      Q("l4-2 어휘", "본문에서 transcripts의 설명으로 알맞은 것은?", ["오디오 내용 전체를 글로 옮긴 것", "영상이 재생될 때 화면에 뜨는 글", "배경 음악의 소리 크기", "글자와 대비되는 배경색", "화면을 읽어 주는 프로그램"], 0,
        "Transcripts are text versions of the entire audio content — 대본 = 오디오 전체를 글로. 영상이 나오는 동안 화면에 뜨는 것은 captions(자막).", ["대본 = 오디오 전체의 글", "그건 captions(자막)", "볼륨 조절 이야기", "배경색 대비 이야기", "screen reader(4과 ①)"]),
      OX("l4-2 내용", "자막(captions)에는 말한 내용뿐 아니라 음악과 다른 소리에 대한 설명도 들어간다.", true, "Captions include not only the text version of the spoken words but also descriptions of the music and other sounds — not only A but also B."),
      OX("l4-2 구문", "'Having a visual disability doesn’t necessarily mean a person can’t see at all.'은 시각 장애가 있으면 전혀 볼 수 없다는 뜻이다.", false, "not necessarily = 반드시 ~인 것은 아니다(부분 부정). 시각 장애가 있어도 전혀 못 보는 것은 아니고, 그냥 시력이 나쁜 사람(노인 등)도 많다."),
      Q("l4-2 어휘", "'a background color that contrasts with the color of their text'에서 contrasts with의 뜻으로 알맞은 것은?", ["~와 뚜렷이 대비되다", "~와 똑같다", "~를 숨기다", "~를 바꾸다", "~를 읽어 주다"], 0,
        "contrast with = ~와 대조를 이루다. 글자색과 확 다른 배경색이라 시력이 나쁜 사람도 글자가 또렷이 보인다.", ["contrast = 대비", "반대 — 같으면 안 보인다", "hide", "change", "read aloud"]),
    ],
    deep: [
      Q("l4-2 순서 배열", "주어진 문장 다음에 이어질 글의 순서로 가장 알맞은 것은?\nIn some cases, audio content cannot be accessed or understood.\n(A) Therefore, accessible websites often offer other ways to access information that is presented in audio form.\n(B) For example, they may provide transcripts or captions that can help users access this information.\n(C) Some people may have hearing disabilities, while others might be in places where they can’t listen to audio, such as a quiet library.", ORDER, 3,
        "오디오를 쓸 수 없는 경우가 있다 → (C) 어떤 경우인지(청각 장애·조용한 도서관) → (A) Therefore 다른 방법을 준다 → (B) For example 대본·자막.",
        ["(A) Therefore의 이유((C))가 아직 없음", "(B) 예시가 (A) 방법 말하기보다 먼저 나옴", "(B)가 (C)보다 먼저 — 예시가 원인보다 앞섬", "(C) 원인 → (A) 그래서 다른 방법 → (B) 예: 대본·자막", "(B)가 (A)보다 먼저 — 예시가 앞섬"]),
      Q("l4-2 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nThis makes it difficult for them to read.\nHaving a visual disability doesn’t necessarily mean a person can’t see at all. ( ① ) Some people, including many elderly people, simply have poor eyesight. ( ② ) For this reason, accessible websites have a background color that contrasts with the color of their text. ( ③ ) This makes the text clear enough for most people to see. ( ④ ) As for audio content, accessible websites allow users to adjust the volume of background sound or to turn it off altogether. ( ⑤ )", ["①", "②", "③", "④", "⑤"], 1,
        "This = '시력이 나쁨', them = 노인 등 시력이 나쁜 사람들. 시력이 나쁨 → 그래서 읽기 어렵다(②) → For this reason(이 이유로) 대비되는 배경색.",
        ["them이 가리킬 '시력 나쁜 사람들'이 아직 없음", "시력이 나쁨 → 읽기 어려움 → 그래서(For this reason) 배경색", "이미 '이 이유로' 해결책이 나온 뒤라 늦음", "글자가 또렷해졌다는 말 뒤에 '읽기 어렵다'는 모순", "오디오 이야기로 넘어간 뒤 — 엉뚱함"]),
      Q("l4-2 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\nAccessible websites often offer other ways to access information that (A) [is / are] presented in audio form. … This makes the text clear enough for most people (B) [to see / seeing]. … accessible websites allow users (C) [to adjust / adjusting] the volume of background sound.", ["is – seeing – to adjust", "are – to see – adjusting", "is – to see – to adjust", "are – seeing – to adjust", "is – to see – adjusting"], 2,
        "(A) 선행사 information은 셀 수 없는 명사 → 단수 is. (B) 형용사 + enough + to부정사 → clear enough to see. (C) allow + 목적어 + to부정사 → to adjust.",
        ["(B) enough 뒤에는 to부정사", "(A) information은 단수 / (C) allow O to-v", "is · to see · to adjust 모두 맞음", "(A) are ✗ / (B) seeing ✗", "(C) allow 뒤 목적격 보어는 to부정사"]),
      Q("l4-2 함축", "밑줄 친 문장이 뜻하는 바로 가장 알맞은 것은?\nHaving a visual disability doesn’t necessarily mean a person can’t see at all.", ["시각 장애가 있는 사람은 모두 전혀 볼 수 없다.", "시각 장애가 있어도 어느 정도는 볼 수 있는 사람이 있다.", "시각 장애가 있는 사람은 볼 필요가 없다.", "노인에게는 시각 장애가 없다.", "시각 장애가 있는 사람은 글을 읽지 않는다."], 1,
        "not necessarily(반드시 ~는 아니다) = 부분 부정. 바로 뒤 '많은 노인처럼 그냥 시력이 나쁜 사람도 있다'가 이를 보여 준다.",
        ["부분 부정을 전체 부정으로 잘못 읽음", "전혀 못 보는 건 아니고 시력이 나쁜 경우도 있다", "본문에 없는 말", "오히려 노인 중 시력이 나쁜 사람이 많다", "읽기 어려울 뿐 — 그래서 배경색을 대비시킨다"]),
      Q("l4-2 요약문", "다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 알맞은 것은?\n[4과 ② 본문 전체]\n→ Accessible websites provide transcripts and captions for people who can’t ___(A)___ audio, and use ___(B)___ colors so that people with poor eyesight can read the text.", ["hear – contrasting", "see – similar", "hear – similar", "see – contrasting", "read – bright"], 0,
        "청각 장애나 조용한 장소 때문에 오디오를 못 듣는 사람 → (A) hear. 글자색과 대비되는 배경색 → (B) contrasting.",
        ["듣다 / 대비되는", "(A) 오디오는 듣는 것 (B) 비슷하면 안 보임", "(B) 비슷한 색이면 글자가 묻힌다", "(A) 오디오는 '보는' 게 아님", "(A)(B) 모두 다름 — 밝기가 아니라 대비"]),
    ],
  },
  "l4-3": {
    checks: [
      Q("l4-3 어휘", "'They rely on their keyboards, rather than a mouse, to navigate websites.'에서 rely on의 뜻으로 알맞은 것은?", ["~에 의존하다", "~를 고치다", "~를 거절하다", "~를 사다", "~를 숨기다"], 0,
        "rely on = ~에 의지하다. 손을 움직이기 어려운 사람들은 마우스 대신(rather than) 키보드로 웹사이트를 돌아다닌다.", ["rely on = 의존하다", "fix", "refuse", "buy", "hide"]),
      OX("l4-3 어휘", "본문의 fields는 '정보를 입력하는 칸'을 뜻한다.", true, "fields, which are spaces where information is entered — 콤마 뒤 which절이 fields를 직접 설명한다(밭·분야의 뜻이 아님)."),
      OX("l4-3 내용", "색맹이 있는 사람은 모든 색을 전혀 구별하지 못한다.", false, "find it difficult to tell some colors apart — '어떤(some)' 색들을 구별하기 어려울 뿐이다."),
      Q("l4-3 어휘", "'regardless of abilities or situations'의 뜻으로 알맞은 것은?", ["능력이나 상황에 관계없이", "능력이나 상황에 따라", "능력이나 상황 때문에", "능력이나 상황 대신에", "능력이나 상황을 위해"], 0,
        "regardless of = ~에 상관없이. 접근성 기능은 장애가 있든 없든, 어떤 상황이든 모두에게 온라인 경험을 쉽게 만든다.", ["regardless of = 상관없이", "depending on의 뜻", "because of의 뜻", "instead of의 뜻", "for의 뜻"]),
    ],
    deep: [
      Q("l4-3 순서 배열", "주어진 문장 다음에 이어질 글의 순서로 가장 알맞은 것은?\nColor blindness is a common visual disability.\n(A) This ensures that everyone can tell the two lines apart.\n(B) People with color blindness find it difficult to tell some colors apart. This can cause problems, especially when graphs and charts only use colors to show the differences between sets of information.\n(C) Accessible websites use other indicators along with the colors. For example, a line in green may also be dotted, while a line in blue is solid.", ORDER, 2,
        "색맹은 흔한 시각 장애 → (B) 일부 색 구별이 어려워 색만 쓴 그래프가 문제 → (C) 그래서 색과 함께 다른 표시(점선·실선) → (A) This(= 점선·실선)로 두 선을 구별할 수 있다.",
        ["(A)의 the two lines가 (C)의 선 예시보다 먼저 나옴", "(A)가 (C)보다 먼저 — the two lines가 가리킬 말이 없음", "(B) 문제 → (C) 해결(다른 표시) → (A) 결과", "(C) 해결이 (B) 문제보다 먼저", "(C)가 첫 문장 바로 뒤면 왜 다른 표시가 필요한지 모름"]),
      Q("l4-3 문장 삽입", "글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 알맞은 곳은?\nFor example, they can use the tab key to jump from one part of a web page to another.\nOn accessible websites, users can access everything on the site using only a keyboard. ( ① ) This means that links, buttons, and fields, which are spaces where information is entered, can be accessed through keyboard navigation. ( ② ) Users navigate the websites by making use of keys such as the space bar, the arrow keys, the enter key, and the tab key. ( ③ ) Both users with disabilities and those with temporarily injured hands can benefit from this kind of navigation. ( ④ ) Color blindness is a common visual disability. ( ⑤ )", ["①", "②", "③", "④", "⑤"], 2,
        "키 목록(space bar, arrow, enter, tab) 바로 뒤(③)에 'For example, tab 키로 …'가 와서 그중 하나를 예로 든다. 그다음 '이런 탐색은 모두에게 도움'으로 정리.",
        ["아직 tab 키가 나오기 전", "키 목록보다 먼저라 tab key가 갑자기 나옴", "키 목록 → 예: tab 키 → 이런 탐색의 이점", "이미 '이런 탐색' 정리 뒤라 늦음", "색맹 이야기로 넘어간 뒤 — 엉뚱함"]),
      Q("l4-3 어법", "(A), (B), (C)의 각 네모 안에서 어법에 맞는 표현으로 가장 알맞은 것은?\nOn accessible websites, users can access everything on the site (A) [using / used] only a keyboard. This means that links, buttons, and fields, (B) [which / what] are spaces where information is entered, can be accessed through keyboard navigation. … People with color blindness find (C) [it / them] difficult to tell some colors apart.", ["using – what – it", "used – which – it", "using – which – them", "using – which – it", "used – what – them"], 3,
        "(A) 사용자가 키보드를 '사용하면서' — 능동 분사구문 → using. (B) 콤마 뒤 선행사(fields)를 받는 계속적 용법 → which(what은 선행사를 포함하므로 ✗). (C) 진목적어 to tell ~을 대신하는 가목적어 → it.",
        ["(B) 선행사 fields가 있으므로 what ✗", "(A) 사용자가 키보드를 쓰는 능동 — used ✗", "(C) 가목적어는 it", "using · which · it 모두 맞음", "(A)(B)(C) 모두 틀림"]),
      Q("l4-3 주제", "Culture Notes 글(읽기·쓰기 방향)의 주제로 가장 알맞은 것은?", ["모든 나라의 웹사이트는 같은 형식이다.", "문화마다 다른 읽기·쓰기 방향을 고려해 웹사이트 배치를 바꾼다.", "서양 사람들은 위에서 아래로 읽는다.", "검색 버튼은 언제나 화면 오른쪽에 있다.", "일본 웹사이트는 오른쪽에서 왼쪽으로 쓴다."], 1,
        "읽기·쓰기 방향이 문화마다 다르다(서양 →, 일부 중동 ←, 일본 ↓) → 일부 글로벌 웹사이트는 이를 고려해 지역마다 배치(검색 버튼·로고 위치)를 바꾼다.",
        ["언어 설정을 바꾸면 다른 형식이 보인다", "차이 + 웹사이트가 이를 고려해 바꿈", "서양은 왼쪽 → 오른쪽", "오른쪽 → 왼쪽으로 읽는 나라에서는 검색 버튼이 왼쪽", "일본은 위에서 아래로"]),
      Q("l4-3 요약문", "다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말로 가장 알맞은 것은?\nThe accessibility features of websites don’t just help people with disabilities. They can make online experiences easier for everyone, regardless of abilities or situations. When websites are easy to navigate and understand, we can all benefit from a more inclusive online experience.\n→ Accessibility features benefit not only people with ___(A)___ but everyone, creating a more ___(B)___ online experience.", ["skills – inclusive", "disabilities – exclusive", "computers – expensive", "keyboards – limited", "disabilities – inclusive"], 4,
        "don’t just help people with disabilities → (A) disabilities. a more inclusive online experience → (B) inclusive(모두를 포함하는).",
        ["(A) 능력 있는 사람이 아니라 장애가 있는 사람", "(B) exclusive(배타적인)는 반대", "본문과 무관", "본문과 무관", "장애 / 포용적인"]),
    ],
  },
};

const repo = process.argv[2] || ".";
for (const [id, add] of Object.entries(PACKS)) {
  const f = path.join(repo, "web/content/packs/english", `${id}.json`);
  const p = JSON.parse(fs.readFileSync(f, "utf8"));
  const mine = (q) => typeof q.source === "string" && q.source.startsWith("보충 · ");
  p.checks = [...p.checks.filter((q) => !mine(q)), ...add.checks];
  p.deep.questions = [...p.deep.questions.filter((q) => !mine(q)), ...add.deep];
  fs.writeFileSync(f, JSON.stringify(p, null, 2) + "\n");
  console.log(id, "checks", p.checks.length, "deep", p.deep.questions.length);
}

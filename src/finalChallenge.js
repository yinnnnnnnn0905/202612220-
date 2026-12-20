// 最終挑戰：題目及評分獨立於 Three.js，方便檢查與修改。
export const finalQuestions = [
  {
    question: "太空船先拜訪離太陽最近的行星，再拜訪表面溫度最高的行星。它應該依序前往哪兩顆行星？",
    options: ["金星 → 水星", "水星 → 火星", "水星 → 金星", "地球 → 水星"],
    answer: 2,
    explain: "水星最靠近太陽，但金星有濃厚的二氧化碳大氣層，強烈的溫室效應讓它的表面比水星更熱。"
  },
  {
    question: "探險隊想先在紅色岩石地面採集樣本，再到太陽系最大的行星觀察風暴。哪一種安排最合理？",
    options: ["在火星採樣，再從木星的研究平台觀測", "在木星採樣，再從火星的研究平台觀測", "在地球採樣，再到金星觀測", "在木星的固體地面降落，再到地球觀測"],
    answer: 0,
    explain: "火星表面的含鐵物質氧化後呈現紅色；木星是最大的行星，擁有大紅斑，而且沒有可供太空人站立的固體地表。"
  },
  {
    question: "指揮中心收到三筆外側行星觀測紀錄：① 華麗的冰塊與岩石環、② 幾乎側躺著自轉、③ 距離太陽最遠。依序是哪三顆行星？",
    options: ["天王星、土星、海王星", "海王星、天王星、土星", "土星、海王星、天王星", "土星、天王星、海王星"],
    answer: 3,
    explain: "土星以美麗的行星環聞名；天王星的自轉軸傾斜約 98 度；海王星是八大行星中距離太陽最遠的一顆。"
  }
];

export const finalAwards = [
  { name: "星空見習員", icon: "✦", color: "#b7d2ff", description: "完成八大行星探索已經很了不起！帶著今天學到的知識，繼續勇敢探索宇宙。" },
  { name: "星球探險家", icon: "✧", color: "#7de6d0", description: "你已經掌握一部分太陽系知識，是值得肯定的小小探索者！" },
  { name: "星際領航員", icon: "✷", color: "#e0b6ff", description: "你能運用大部分星球知識，帶領探險隊找出正確的航行方向！" },
  { name: "太陽系知識大師", icon: "✵", color: "#ffda82", description: "三題全部答對！你已成功整合太陽系知識，完成最高等級的星際挑戰！" }
];

// 僅接受從第一題起連續、有效的已確認答案；不要信任儲存的分數或稱號。
export function normalizedFinal(saved) {
  const answers = [];
  if (Array.isArray(saved?.answers)) {
    for (const [i, answer] of saved.answers.entries()) {
      if (!finalQuestions[i] || !Number.isInteger(answer) || answer < 0 || answer >= finalQuestions[i].options.length) break;
      answers.push(answer);
    }
  }
  return { answers, acknowledged: answers.length === finalQuestions.length && saved?.acknowledged === true };
}

export function recordFinalAnswer(saved, index, answer) {
  const result = normalizedFinal(saved);
  if (index !== result.answers.length || !finalQuestions[index] || !Number.isInteger(answer) || answer < 0 || answer >= finalQuestions[index].options.length) return null;
  return { answers: [...result.answers, answer], acknowledged: false };
}

export function finalResult(saved) {
  const { answers } = normalizedFinal(saved);
  if (answers.length !== finalQuestions.length) return null;
  const score = answers.filter((a, i) => a === finalQuestions[i].answer).length;
  return { score, award: finalAwards[score], answers };
}

export function eligibleForFinal(count, saved) {
  return count === 8 && !normalizedFinal(saved).acknowledged;
}

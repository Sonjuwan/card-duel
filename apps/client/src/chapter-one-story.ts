import readingTable from './prairie-dialogue-reading.json' with {type:'json'};
import story from '../../../data/prairie/story/chapter-one.json' with {type:'json'};

export const chapterOneOpening=story.opening;
export function chapterOneStage(stage:number){
  return story.stages[String(stage) as keyof typeof story.stages];
}
// D377 · offline Korean reference readings in milliseconds. No voice audio ships.
const readings:Readonly<Record<string,Readonly<Record<string,number>>>>=readingTable;
const opponents:Readonly<Record<string,{name:string;lines:Readonly<Record<string,string>>}>>=story.opponents;
export function chapterOpponentLine(variant:string,turn:number){
  const id=variant.replace(/_(aggro|midrange|control|big)$/u,'');
  const opponent=opponents[id],turnKey=String(turn);
  const text=opponent?.lines[turnKey];
  return opponent&&text?{speaker:opponent.name,text,spokenMs:readings[id]?.[turnKey]}:undefined;
}

// D375 · approved first-arrival and first-victory scripts.
export const prairieStageScenes=[
  {
    "arrival": "마을로 돌아온 밀가루 수레에 마부 미루가 없다. 검문소에서 오늘 새벽 수레를 본 사람을 찾아보자.",
    "victory": "제빵사가 차축에서 미루의 숟갈을 풀어 건넨다. “말은 왔으니, 애가 걸어오는지만 봐 줘요.”"
  },
  {
    "arrival": "밀가루 수레가 지나온 목초지에 바퀴 자국이 남아 있다. 밤새 양을 지켰다는 목동은 무엇을 보았을까?",
    "victory": "목동이 수레가 꺾인 자리를 직접 짚는다. 여행자는 야영지로 이어지는 두 줄의 자국을 따라간다."
  },
  {
    "arrival": "수레 자국이 빈 야영지로 이어진다. 늘어선 천막 사이에서 미루가 남긴 흔적을 찾아보자.",
    "victory": "천막이 들리고 다친 미루가 나온다. 말이 돌아왔다는 말에 처음으로 웃다가, 길표식 이야기에 숟갈만 만진다."
  },
  {
    "arrival": "미루는 찾았지만 함께 떠난 사람들과 밀가루는 어디로 갔을까? 강나루 창고에서 그날 들어온 짐을 짚어 보자.",
    "victory": "갑판원이 씩 웃고, 영수증에 찍힌 도장 자국의 빈칸을 손톱으로 짚어 준다. ‘나루 통과’, 깨진 도장, 화물 번호와 수납 번호가 남는다."
  },
  {
    "arrival": "돌에 새긴 길과 나무 안내판이 가리키는 길이 다르다. 그날 수레에서 내려 이 갈림길을 본 사람은 미루였다.",
    "victory": "미루가 임시판을 옆으로 젖혀 돌의 두 화살표를 다시 보이게 한다. 처음의 구조와 이후의 고정은 다른 행동이었다고 여행자에게 털어놓는다."
  },
  {
    "arrival": "표식을 따라가니 갈대 사이로 돌여울이 보인다. 사람은 건널 만한데, 짐을 실은 수레도 이쪽으로 왔을까?",
    "victory": "여행자가 단단한 길과 바퀴가 빠질 곳을 가리킨다. 미루는 남이 남긴 표식을 따르다가 처음으로 다음 사람을 위한 표식을 곁에서 본다. 마지막 돌에서 미루가 마른 신발을 자랑하려고 발을 들자, 신발코 위에 타고 온 개구리 한 마리가 폴짝 내린다."
  },
  {
    "arrival": "흩어진 호위대와 상인들이 옛길 앞에 모였다. 마을에서 기다리는 밀가루부터 실어 나를 차례다.",
    "victory": "아이들이 첫 수레를 따라 달린다. 책임자는 남은 수레 앞에 줄을 다시 건다. 웃던 미루가 빵을 주머니에 넣는다."
  },
  {
    "arrival": "다시 길을 나서려니 수레의 차축이 삐걱댄다. 수리터엔 제 차례를 기다리는 마부와 하역꾼들이 가득하다.",
    "victory": "수리공도 망치 손잡이로 미루의 박자를 받아친다. 다 멎은 뒤 느슨한 종만 혼자 땡 울린다. 미루는 마지막 수레에 밧줄을 올린다."
  },
  {
    "arrival": "상인 하나가 구겨진 영수증을 내민다. 강나루에서 보았던 도장 자국이 눈에 밟힌다.",
    "victory": "두 영수증을 같은 짐 위에 올린다. ‘나루 통과’ 항목, 통과 날짜와 화물 번호는 같고 수납 번호는 둘이다. 각각 돈을 받았다는 표시도 있다. 새 못을 누가 박았는지는 아직 밝혀지지 않았다."
  },
  {
    "arrival": "짐을 찾으러 강을 건너야 한다. 갈대 사이로 돌아오는 나룻배엔 멀쩡한 밧줄이 한 가닥뿐이다.",
    "victory": "낡은 줄을 갈고 갈대 뒤 선착장에 끝을 맨다. 여행자가 돌계단의 위치와 등불을 함께 기억한다."
  },
  {
    "arrival": "사라진 밀 포대가 경매 저울 앞에 쌓여 있다. 첫값을 부르기 전에 상인이 들고 온 영수증을 펼쳐 보자.",
    "victory": "상인이 같은 화물 번호가 찍힌 두 영수증을 저울 위에 놓는다. 경매가 멈추고 동료와 짐이 풀려난다. 포대를 배에 옮기는 동안 마른 문턱 위로 물이 차오른다."
  },
  {
    "arrival": "창고 문턱까지 차오른 물이 나루를 덮쳤다. 건너편에 사람이 남았는데 물소리에 외침이 묻힌다.",
    "victory": "포대가 물살에 떠내려가고 마지막 하역꾼이 배에 오른다. 미루는 빈손으로 탄 사람에게 먼저 숟갈을 쥐여 준다. 하역꾼은 아까처럼 두드릴 듯 손을 들었다가, 말없이 미루 손을 한 번 꼭 잡는다."
  },
  {
    "arrival": "나루에서 건져 낸 하역꾼이 산길 초소를 가리킨다. 물에 떠내려간 포대가 화물의 전부는 아니었다.",
    "victory": "구한 사람이 길잡이로 나선다. 그는 마른 창고의 위치와 원래 인수 기록을 남긴 야영지를 짚어 준다."
  },
  {
    "arrival": "화물이 옮겨 간 날의 기록을 찾아 야영지로 왔다. 불에 탄 천막 사이에 인수함 하나가 남아 있다.",
    "victory": "책임자가 서명한 첫 대피 지시문을 꺼낸다. 처음 사람을 살린 결정과 나중에 운임을 두 번 받은 결정이 한 사람에게서 나왔다."
  },
  {
    "arrival": "젖은 영수증과 첫 대피 지시문을 들고 마지막 인수장에 섰다. 큰물이 빠진 뒤에도 왜 짐은 주인에게 돌아가지 않았을까?",
    "victory": "책임자가 이중 청구를 지우고 자기 이름으로 채무를 적는다. 다음 아침 제빵사가 내준 빵에는 꼬리가 두 개다. 미루가 더 바삭하게 탄 쪽을 떼어 여행자에게 건넨다."
  }
] as const;

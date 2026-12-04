import {LobbyDialog} from './lobby-dialog.tsx';
import {chapterSoundtrack} from './chapter-music.ts';

export function MusicCredits(){
  return <LobbyDialog label="음악 크레디트" showTitle>
    <p>원곡 전체를 MP3로 변환했습니다. 재생 음량은 게임에서 조절됩니다.</p>
    <ul className="chapter-music-credits">
      {Object.values(chapterSoundtrack).map(track=><li key={track.file}>
        <strong>{track.title}</strong> · {track.artist}
        {'stage' in track&&<> · {track.stage}번 {track.stageName}</>}
        {'credit' in track&&<small>{track.credit}</small>}
        <small>{'licenseUrl' in track?<a href={track.licenseUrl} target="_blank" rel="noreferrer">{track.license}</a>:track.license}
          {' · '}<a href={track.source} target="_blank" rel="noreferrer">음원 출처</a></small>
      </li>)}
    </ul>
  </LobbyDialog>;
}

import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const baseline='54dfb36a6e3c3da63b04256e68f15e363bd8cf66';
const checksums={
  'game.js':'e1f442dc434cc463485e68f21c49785d0b800dfcb74f1d2bb9df96f2c1c992ea',
  'game.css':'500a1a8b762014a29d4fd2495d4e022529780dce33827a1fc2b2d6fe007a0948',
};
function publishedAsset(name,directory){
  let bytes;
  try{
    bytes=directory?readFileSync(join(directory,name))
      :execFileSync('git',['show',baseline+':ui-preview/'+name],{maxBuffer:24*1024*1024,stdio:['ignore','pipe','pipe']});
  }catch(error){
    throw Error('Fetch the published Pages commit or set RUNEHALL_0342_PUBLISHED_DIR.',{cause:error});
  }
  if(createHash('sha256').update(bytes).digest('hex')!==checksums[name])
    throw Error('Published v0.342.0 checksum mismatch: '+name);
  return bytes.toString('utf8');
}

function materialRange(css){
  const startMarker='.faction-warrior{--frame-material:';
  const endMarker='.battle-settings-dialog{box-sizing:border-box;';
  const start=css.indexOf(startMarker),end=css.indexOf(endMarker,start);
  if(start<0||end<=start||css.indexOf(startMarker,start+1)!==-1||
    !css.slice(start,end).includes('.compact-hand-thumbnail.faction-priest .card-name'))
    throw Error('Unexpected location of compiled card material rules');
  return [start,end];
}

// v0.342.0 already includes the published reward-track code. Preserve its
// executable and replace only the version marker and compiled material rules.
export function retainRunehall0342(html,directory){
  const stylePattern=/<style>([\s\S]*?)<\/style>/;
  const scriptPattern=/<script type="module">([\s\S]*?)<\/script>/;
  const next=html.match(stylePattern)?.[1];
  if(!next||!scriptPattern.test(html)||!html.includes('RUNEHALL v0.343.0'))
    throw Error('Expected compiled v0.343.0 shell');
  const original=publishedAsset('game.css',directory);
  const script=publishedAsset('game.js',directory);
  const marker='name:`card-duel`,version:`0.342.0`';
  if(script.split(marker).length!==2)throw Error('Published package version marker is not unique');
  const [start,end]=materialRange(original),[nextStart,nextEnd]=materialRange(next);
  const css=original.slice(0,start)+next.slice(nextStart,nextEnd)+original.slice(end);
  return html.replace(stylePattern,()=>'<style>'+css+'</style>')
    .replace(scriptPattern,()=>'<script type="module">'+script.replace(marker,marker.replace('342','343'))+'</script>');
}

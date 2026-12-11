import {renameSync} from 'node:fs';

const paused=new Int32Array(new SharedArrayBuffer(4));
const transientSharing=new Set(['EPERM','EACCES','EBUSY']);

/** Windows readers or antivirus can briefly deny replacement. Keep the
 * previous file visible and retry the same atomic rename without unlinking. */
export function replaceResearchFile(stage,destination){
  for(let attempt=0;;attempt++){
    try{renameSync(stage,destination);return;}
    catch(error){
      if(process.platform!=='win32'||!transientSharing.has(error.code)||attempt>=10)throw error;
      Atomics.wait(paused,0,0,Math.min(20*2**attempt,200));
    }
  }
}

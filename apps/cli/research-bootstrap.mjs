import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {installOnline,openResearchUI,requestSavedStop} from './research-online.mjs';
import {replaceResearchFile} from './research-files.mjs';

const root=resolve(process.argv[2]??process.cwd());
const session=resolve(root,process.argv[3]??'wayrune-research-session');
const description=join(root,'research-program.json');
function write(path,bytes){
  const stage=path+'.'+randomUUID()+'.tmp';
  writeFileSync(stage,bytes,{flag:'wx',flush:true});
  replaceResearchFile(stage,path);
}
try{
  if(!existsSync(description))throw Error('기존 웨이룬 연구기의 설치 폴더에서 실행하세요.');
  const current=JSON.parse(readFileSync(description,'utf8')).version;
  const result=await installOnline({root,session,current,progress:state=>console.log(state),
    quiesce:()=>requestSavedStop(session),open:process.env.WAYRUNE_NO_BROWSER!=='1',
    async launcher(program,options){
      const release=join(dirname(program),'..','..'),paths=['apps/cli/research-launch.mjs','START-APPROVED-RESEARCH.cmd'];
      const prior=paths.map(path=>readFileSync(join(root,path)));
      const next=paths.map(path=>readFileSync(join(release,path)));
      for(const [i,path] of paths.entries()){
        const archive=join(root,path+'.before-online-update');
        if(!existsSync(archive))writeFileSync(archive,prior[i],{flag:'wx',flush:true});
      }
      try{
        paths.forEach((path,i)=>write(join(root,path),next[i]));
        return await openResearchUI(program,options);
      }catch(error){
        paths.forEach((path,i)=>write(join(root,path),prior[i]));
        throw error;
      }
    },
  });
  console.log('WAYRUNE research UI '+result.url);
}catch(error){console.error(error.message);process.exitCode=1;}

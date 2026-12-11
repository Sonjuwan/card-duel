import assert from 'node:assert/strict';

// Isolated in-memory implementation of the GitHub API contract. It never contacts GitHub.
export function syncTestRemote(){
  const files=new Map(), commits=[];
  let privateRepo=true, online=true, writer=true, loseResponse=false, concurrent=false;
  const reject=status=>{throw Object.assign(Error('시험 GitHub HTTP '+status),{status});};
  const repository='fixture/research-private';
  const api=async (token,route,method='GET',body)=>{
    assert.match(token,/^github_pat_/);
    if(!online)reject(503);
    const [endpoint,query]=route.split('?'),args=new URLSearchParams(query);
    if(endpoint==='repos/'+repository)return {id:73486,full_name:repository,private:privateRepo,
      visibility:privateRepo?'private':'public',permissions:{push:writer},default_branch:'main'};
    if(endpoint==='repos/'+repository+'/commits'){
      const file=files.get(args.get('path'));
      return file?[{sha:file.sha}]:[];
    }
    const file=endpoint.split('/contents/')[1];
    assert.match(file??'',/^experiments\/[a-f0-9]{64}\.json$/);
    if(method==='GET'){
      const row=files.get(file);
      if(!row||(args.get('ref')!=='main'&&args.get('ref')!==row.sha))reject(404);
      return {content:row.content};
    }
    if(!privateRepo||!writer)reject(403);
    assert.equal(body.branch,'main');assert.equal(body.sha,undefined);
    if(files.has(file))reject(422);
    if(concurrent){concurrent=false;commits.push('other-pc');reject(409);}
    const sha=String(commits.length+1).padStart(40,'0');
    files.set(file,{content:body.content,sha});commits.push(file);
    if(loseResponse){loseResponse=false;reject(503);}
    return {commit:{sha}};
  };
  return {repository,api,files,commits,
    online:value=>{online=value;},permission:value=>{writer=value;},visibility:value=>{privateRepo=value;},
    loseNextResponse:()=>{loseResponse=true;},concurrentCommit:()=>{concurrent=true;}};
}

import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';

const publishedCommit='41875acbb3c597d70449e92e8efc7d8dd5bca5e9';
const publishedHashes={
  'game.js':'f7b7a6ab9a9ec33fca93824655aa8378c4889b4340574029cbc6265ec960bfc2',
  'game.css':'b2a68877391b2fd93274686a2ba3790084245f3fd1b3c4cfa3f0146c6301eadf',
};

function requireReleaseAsset(directory,name){
  let data;
  try{
    data=directory?readFileSync(join(directory,name))
      :execFileSync('git',['show',publishedCommit+':ui-preview/'+name],{maxBuffer:24*1024*1024,stdio:['ignore','pipe','pipe']});
  }catch(error){
    throw Error('The v0.341.0 Pages build is missing. Fetch gh-pages or set RUNEHALL_0341_PUBLISHED_DIR.',{cause:error});
  }
  if(createHash('sha256').update(data).digest('hex')!==publishedHashes[name])
    throw Error('Expected the published RUNEHALL v0.341.0 '+name);
  return data.toString('utf8');
}

function parse(script){
  const file=ts.createSourceFile('game.js',script,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const declarations=file.statements.flatMap(node=>ts.isVariableStatement(node)?[...node.declarationList.declarations]:[node]);
  return {file,declarations};
}

function uniquePart({file,declarations},anchor){
  const matches=declarations.filter(node=>node.end-node.pos<8000&&node.getText(file).includes(anchor));
  if(matches.length!==1)throw Error('Unexpected compiled battle section: '+anchor);
  return matches[0];
}

function renameIdentifiers(node,file,names){
  const edits=[];
  const visit=child=>{
    if(ts.isIdentifier(child)&&Object.hasOwn(names,child.text))
      edits.push([child.getStart(file)-node.getStart(file),child.end-node.getStart(file),names[child.text]]);
    ts.forEachChild(child,visit);
  };
  visit(node);
  return replaceRanges(node.getText(file),edits);
}

function replaceRanges(text,changes){
  for(const [start,end,value] of changes.sort((a,b)=>b[0]-a[0]))text=text.slice(0,start)+value+text.slice(end);
  return text;
}

/**
 * v0.341.0 shipped its reward track in the Pages executable only. Start with
 * that exact release, keep its reward and game code intact, and transplant
 * the small battle renderers compiled from the branch's React sources.
 * These binding names are specific to the pinned v0.341.0 and v0.342.0 builds.
 */
export function retainRunehall0341(html,directory){
  const scriptPattern=/<script type="module">([\s\S]*?)<\/script>/;
  const stylePattern=/<style>([\s\S]*?)<\/style>/;
  const nextScript=html.match(scriptPattern)?.[1],nextStyle=html.match(stylePattern)?.[1];
  if(!nextScript||!nextStyle||!html.includes('RUNEHALL v0.342.0'))throw Error('Expected the compiled RUNEHALL v0.342.0 shell');
  const publishedScript=requireReleaseAsset(directory,'game.js');
  const publishedStyle=requireReleaseAsset(directory,'game.css');
  const old=parse(publishedScript),next=parse(nextScript);
  const parts=[
    ['`card-back-row`','`compact-hand-count`',{tr:'or',ln:'mn',Qt:'nn'}],
    ['`impact-rail-shell`','`impact-rail-shell`',{Cl:'Tl',yl:'Sl',xl:'Cl',In:'Vn',vl:'xl',Sl:'wl',bl:'rhVisibleMobileImpact'}],
    ['`impact-history`','`impact-history`',{Sl:'wl',bl:'rhVisibleMobileImpact'}],
    ['turn:`턴 변경`','turn:`효과 발동`',{yl:'Sl'}],
    ['turn:`↻`','turn:`✦`',{vl:'xl'}],
  ];
  const edits=parts.map(([before,after,names])=>{
    const original=uniquePart(old,before),candidate=uniquePart(next,after);
    const declaration=ts.isVariableDeclaration(original);
    if(declaration&&(!ts.isVariableDeclaration(candidate)||names[candidate.name.getText(next.file)]!==original.name.getText(old.file)))
      throw Error('Compiled binding changed: '+before);
    return [original.getStart(old.file),original.end,renameIdentifiers(candidate,next.file,names)];
  });
  const predicate=uniquePart(next,'`턴 변경`)');
  if(!ts.isFunctionDeclaration(predicate)||predicate.name?.text!=='bl')throw Error('Compiled action filter changed');
  if(publishedScript.includes('rhVisibleMobileImpact'))throw Error('Action filter binding already exists');
  const oldVersion='name:`card-duel`,version:`0.341.0`',versionAt=publishedScript.indexOf(oldVersion);
  if(versionAt<0||publishedScript.indexOf(oldVersion,versionAt+1)!==-1)throw Error('Published package version not unique');
  edits.push([versionAt,versionAt+oldVersion.length,oldVersion.replace('341','342')]);
  const script=replaceRanges(publishedScript,edits)+'\n'+renameIdentifiers(predicate,next.file,{bl:'rhVisibleMobileImpact'})+'\n';
  const oldMobile=publishedStyle.indexOf('@media (orientation:landscape) and (height<=540px){.game-main .duel-screen.preview-compact .battle-arena.classic-table{--rh-impact-size:');
  const newMobile=nextStyle.indexOf('.compact-hand-count{display:none}');
  if(oldMobile<0||newMobile<0)throw Error('Compiled mobile stylesheet boundary changed');
  const style=publishedStyle.slice(0,oldMobile)+nextStyle.slice(newMobile);
  return html.replace(scriptPattern,()=>'<script type="module">'+script+'</script>')
    .replace(stylePattern,()=>'<style>'+style+'</style>');
}

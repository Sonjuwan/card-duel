import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {inflateRawSync} from 'node:zlib';

const cap=32*1024*1024;
export function safeResearchPath(path){
  return typeof path==='string'&&path.length<=240&&path.split('/').every(part=>
    /^[\w.-]+$/.test(part)&&part!=='.'&&part!=='..'&&!part.endsWith('.')
    &&!/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(part));
}

// Only regular stored/deflated entries from the verified release archive are
// accepted. The same manifest is checked again before activation.
export function extractResearchZip(bytes,root){
  const fail=()=>{throw Error('지원하지 않거나 손상된 연구 ZIP입니다.');};
  if(bytes.length<22||bytes.length>cap)fail();
  let end=bytes.length-22;
  while(end>=0&&bytes.length-end<=65557&&bytes.readUInt32LE(end)!==0x06054b50)end--;
  if(end<0||bytes.length-end>65557||end+22+bytes.readUInt16LE(end+20)!==bytes.length)fail();
  const count=bytes.readUInt16LE(end+10),base=bytes.readUInt32LE(end+16);
  if(!count||count>512||bytes.readUInt32LE(end+4)!==0||bytes.readUInt16LE(end+8)!==count
      ||base+bytes.readUInt32LE(end+12)!==end)fail();
  let cursor=base,total=0;
  const names=new Set();
  for(let i=0;i<count;i++){
    if(cursor+46>end||bytes.readUInt32LE(cursor)!==0x02014b50)fail();
    const mode=bytes.readUInt32LE(cursor+38)>>>16,flags=bytes.readUInt16LE(cursor+8),method=bytes.readUInt16LE(cursor+10);
    const packed=bytes.readUInt32LE(cursor+20),size=bytes.readUInt32LE(cursor+24),length=bytes.readUInt16LE(cursor+28);
    const next=cursor+46+length+bytes.readUInt16LE(cursor+30)+bytes.readUInt16LE(cursor+32);
    const local=bytes.readUInt32LE(cursor+42);
    if(next>end||!length||(flags&~0x080e)!==0||![0,8].includes(method)||(mode&0xf000)===0xa000
        ||bytes.readUInt16LE(cursor+34)!==0||local+30>base||bytes.readUInt32LE(local)!==0x04034b50)fail();
    const raw=bytes.subarray(cursor+46,cursor+46+length),name=raw.toString('utf8');
    const directory=name.endsWith('/'),path=directory?name.slice(0,-1):name;
    const data=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28);
    if(!safeResearchPath(path)||names.has(path.toLowerCase())||bytes.readUInt16LE(local+26)!==length
        ||!raw.equals(bytes.subarray(local+30,local+30+length))||bytes.readUInt16LE(local+8)!==method
        ||data+packed>base||(total+=size)>cap||directory&&(size||packed))fail();
    names.add(path.toLowerCase());cursor=next;
    if(directory)continue;
    const value=method===0?bytes.subarray(data,data+packed):inflateRawSync(bytes.subarray(data,data+packed),{maxOutputLength:Math.max(1,size)});
    if(value.length!==size)fail();
    const file=join(root,path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,value,{flag:'wx',flush:true});
  }
  if(cursor!==end||!names.has('research-release.json'))fail();
}

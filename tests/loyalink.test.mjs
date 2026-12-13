import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';

// Exercise the shipped Apps Script with in-memory, synthetic spreadsheet rows.
class Sheet {
  rows = [];
  getDataRange(){return {getValues:()=>structuredClone(this.rows)}}
  getLastRow(){return this.rows.length}
  getMaxRows(){return 1000}
  appendRow(row){this.rows.push(row)}
  setFrozenRows(){}
  deleteRows(start,n){this.rows.splice(start-1,n)}
  getRange(r,c,h=1,w=1) {
    const rows=this.rows;
    return {
      getDisplayValues(){return rows.slice(r-1,r+h-1).map(x=>x.slice(c-1,c+w-1).map(String))},
      setNumberFormat(){return this},
      setValue(x){this.setValues(Array.from({length:h},()=>[x]))},
      setValues(data){
        assert.equal(data.length,h);
        data.forEach((row,i)=>{
          assert.equal(row.length,w);
          const target=rows[r-1+i]??=[];
          row.forEach((v,j)=>{target[c-1+j]=v});
        });
      }
    }
  }
}
function fixture(){
  const source=new Sheet();
  source.rows=[
    ['Name','Handphone','Tanggal Lahir','Domisili','Respons WIB','Status Data','Chat pertama WIB'],
    ['Contoh A','628111111111','29/02/2000','Bandung','','Lengkap','2026-01-01 11:00:00'],
    ['Contoh B','628222222222','','','','Kontak baru','2026-02-02 09:00:00']
  ];
  const sheets={Sheet1:source},cache=new Map(),props=new Map();
  const doc={getSheetByName:n=>sheets[n],insertSheet:n=>sheets[n]=new Sheet()};
  const env=vm.createContext({
    SpreadsheetApp:{openById:()=>doc,flush(){}},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
    CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Utilities:{getUuid:randomUUID,formatDate:(d,z,f)=>f==='MM'?d.getMonth()+1:d.getDate()},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})}
  });
  vm.runInContext(readFileSync('backend/Code.gs','utf8'),env);
  env.setup();
  const call=(action,data={})=>env.doPost({postData:{contents:JSON.stringify({action,...data})}});
  const admin=call('adminLogin',{username:'admin',password:props.get('ADMIN_PASSWORD')}).token;
  const login=()=>call('login',{username:'08111111111',password:'29-02-2000'});
  return {call,admin,login,source,sheets,env};
}
test('WA signup is automatic and requires a valid profile for login',()=>{
  const {env,call,login,admin,sheets,source}=fixture();
  assert.equal(login().success,true);
  assert.equal(call('login',{username:'08222222222',password:''}).success,false);
  assert.equal(call('login',{username:'08111111111',password:'31/02/2000'}).success,false);
  assert.equal(call('register',{token:admin}).success,false);
  const id=login().user.id;
  source.rows.push(['Contoh C','628333333333','','','','Kontak baru','2026-03-03 02:00:00']);
  source.rows.splice(1,2,source.rows[2],source.rows[1]);
  const users=call('getAll',{token:admin}).users;
  assert.equal(users.length,3);
  assert.equal(login().user.id,id);
  assert.equal(call('lookupPhone',{token:admin,phone:'+62 8333333333'}).user.stamps,0);
  env.setup();
  assert.equal(sheets.Users.rows.length,4);
});
test('member scope, admin checks and logout',()=>{
  const {login,call,admin}=fixture();
  const {token,user}=login();
  assert.ok(admin && token);
  assert.equal(call('getUser',{id:user.id,token}).success,true);
  for(const action of ['getAll','getDashboardData','resetStamps','addStamp','saveAdminList','getTransactions','getUserVouchers','getUser','getHistory'])
    assert.equal(call(action,{token,id:'other',userId:'other'}).code,'AUTH');
  assert.equal(call('getAll').code,'AUTH');
  call('logout',{token});
  assert.equal(call('getUser',{token,id:user.id}).code,'AUTH');
});
test('stamps, two milestones, one redemption, and reset preserve profile and lifetime total',()=>{
  const {login,call,admin,source}=fixture();
  const {token,user}=login(), userId=user.id;
  const add=count=>call('addStamp',{token:admin,userId,count});
  assert.equal(add(-1).success,false);
  assert.equal(add(11).success,false);
  const r=add(5);
  assert.equal(r.user.stamps,5);assert.equal(r.user.birthDate,'2000-02-29');
  const v=call('getUserVouchers',{token,userId}).vouchers;
  assert.equal(v.length,2);
  const redeem=()=>call('redeemVoucher',{token,userId,voucherId:v[0].id});
  assert.equal(redeem().success,true);assert.equal(redeem().success,false);
  source.rows[1][3]='Bogor';
  const next=login().user;
  assert.equal(next.address,'Bogor');assert.equal(next.stamps,5);
  const reset=call('resetStamps',{token:admin,userId}).user;
  assert.equal(reset.stamps,0);assert.equal(reset.totalStamps,5);
  assert.equal(call('getDashboardData',{token:admin}).data.totalMembers,2);
  assert.equal(call('getVoucherStats',{token:admin}).stats.redeemed,1);
});

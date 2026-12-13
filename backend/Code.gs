// Loyalink | WA Membership API
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_PASSWORD')) props.setProperty('ADMIN_PASSWORD',Utilities.getUuid()+Utilities.getUuid());
  const doc = database_();
  const contacts = waContacts_(doc);
  getOrCreateSheet(doc, 'Users', [
      'id', 'name', 'email', 'phone', 'address', 'referralCode', 'birthDate', 'currentStamps', 'maxStamps', 'createdAt', 'totalStamps'
  ]);
  getOrCreateSheet(doc, 'Transactions', [
      'id', 'userId', 'type', 'amount', 'timestamp', 'dateString'
  ]);
  getOrCreateSheet(doc, 'CheckpointConfig', [
      'maxStamps', 'checkpoints'
  ]);
  // NEW: Initialize Vouchers sheet
  getOrCreateSheet(doc, 'Vouchers', [
      'id', 'userId', 'checkpointStampCount', 'rewardName', 'createdAt', 'expiresAt', 'redeemedAt', 'status'
  ]);
  // NEW: Initialize AdminList sheet
  getOrCreateSheet(doc, 'AdminList', [
      'id', 'name', 'code'
  ]);
  // NEW: Initialize WATemplates sheet
  getOrCreateSheet(doc, 'WATemplates', [
      'key', 'template'
  ]);
  syncContacts_(doc,doc.getSheetByName('Users'),contacts);
  console.log('Loyalink ready: '+contacts.size+' contacts');

}

// Loyalink. Standalone Apps Script. Never write to Sheet1 or Sinkron.
function database_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('WA_SHEET_ID'));
}
function phone_(v) {
  const n = String(v || '').replace(/\D/g, '').replace(/^0/, '62');
  return /^8\d{8,11}$/.test(n) ? '62' + n : n;
}
function birthday_(v) {
  const s = String(v || '').trim();
  const parts = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const iso = parts ? parts[3]+'-'+parts[2].padStart(2,'0')+'-'+parts[1].padStart(2,'0') : s;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const d = new Date(iso+'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0,10)===iso && +d<Date.now() ? iso : '';
}
function safe_(value) {
  const s = String(value || '').trim();
  return /^[=+@-]/.test(s) ? "'"+s : s;
}
function waContacts_(doc) {
  const source = doc.getSheetByName('Sheet1');
  const [header,...rows] = source.getRange(1,1,source.getLastRow(),7).getDisplayValues();
  if (header.slice(0,4).join('|')!=='Name|Handphone|Tanggal Lahir|Domisili') throw Error('WA schema');
  const contacts = new Map();
  for (const [name,number,dob,city,response,status,first] of rows) {
    const phone = phone_(number);
    if (!/^[1-9]\d{6,14}$/.test(phone)) continue;
    if (contacts.has(phone)) throw Error('Duplicate WA number');
    const created = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(first) ? first.replace(' ','T')+'+07:00' : '';
    contacts.set(phone,{phone,name:name||'Member',city,birth:birthday_(dob),status,created});
  }
  return contacts;
}

// Match by canonical phone, never by position in the formula-backed WA sheet.
function syncContacts_(doc,users,contacts) {
  const old = users.getDataRange().getValues().slice(1);
  const index = new Map(old.map((r,i)=>[phone_(r[3]),i]));
  const add = [];
  const max = getCheckpointConfiguration(doc).maxStamps;
  contacts.forEach(c=>{
    const i=index.get(c.phone);
    const fields=[safe_(c.name),'',c.phone,safe_(c.city),'WhatsApp',c.birth];
    if (i===undefined) {
      add.push(['mem-'+Utilities.getUuid(),...fields,0,max,c.created||new Date().toISOString(),0]);
    } else {
      const r=old[i];
      if (String(r[1])!==c.name || String(r[4])!==c.city || formatDate(r[6])!==c.birth || +r[8]!==max) {
        users.getRange(i+2,2,1,6).setNumberFormat('@').setValues([fields]);
        users.getRange(i+2,9).setValue(max);
      }
    }
  });
  if (add.length) {
    const start=users.getLastRow()+1;
    if (start+add.length-1>users.getMaxRows()) users.insertRowsAfter(users.getMaxRows(),add.length);
    users.getRange(start,2,add.length,6).setNumberFormat('@');
    users.getRange(start,1,add.length,11).setValues(add);
  }
  SpreadsheetApp.flush();
}
function session_(role,id) {
  const token=Utilities.getUuid()+Utilities.getUuid();
  CacheService.getScriptCache().put('session:'+token,JSON.stringify({role,id}),7200);
  return token;
}
function allowed_(session,req) {
  if (!session) return false;
  if (session.role==='admin') return true;
  if (session.role!=='member' || !session.id) return false;
  if (req.action==='getUser') return session.id===req.id;
  return ['getHistory','getUserVouchers','redeemVoucher'].includes(req.action) && session.id===req.userId;
}
function login_(doc,req,users) {
  const admin=req.action==='adminLogin';
  const phone=phone_(req.username);
  const cache=CacheService.getScriptCache();
  const key='attempts:'+(admin?'admin':phone.slice(0,16));
  const tries=Number(cache.get(key)||0);
  const denied={success:false,error:'Nomor atau tanggal lahir belum cocok. Lengkapi profil lewat WhatsApp jika diperlukan.'};
  if (tries>=8) return {success:false,error:'Coba kembali dalam 5 menit.'};
  if (admin) {
    const secret=PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD');
    if (secret && req.username==='admin' && req.password===secret) {
      cache.remove(key);
      return {success:true,token:session_('admin','admin')};
    }
    denied.error='Kredensial admin tidak cocok.';
  } else {
    const contacts=waContacts_(doc);
    const c=contacts.get(phone);
    if (c && c.birth && c.birth===birthday_(req.password)) {
      syncContacts_(doc,users,new Map([[phone,c]]));
      const r=users.getDataRange().getValues().slice(1).find(row=>phone_(row[3])===phone);
      cache.remove(key);
      return {success:true,user:mapRowToUser(r,[]),token:session_('member',r[0])};
    }
  }
  cache.put(key,String(tries+1),300);
  return denied;
}

function doGet() { return jsonResponse({service:'Loyalink',version:1}); }
function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonResponse({success:false,error:'Server sibuk. Coba lagi.'});
  try {
    const requestData=JSON.parse(e.postData.contents);
    const action=requestData.action;
    const cache=CacheService.getScriptCache();
    const key='session:'+String(requestData.token||'').slice(0,80);
    const session=JSON.parse(cache.get(key)||'null');
    if (action==='logout') { cache.remove(key); return jsonResponse({success:true}); }
    if (!['login','adminLogin','getCheckpointConfig'].includes(action) && !allowed_(session,requestData))
      return jsonResponse({success:false,code:'AUTH',error:'Silakan masuk kembali.'});
    const doc=database_();
    const usersSheet=doc.getSheetByName('Users');
    const txSheet=doc.getSheetByName('Transactions');
    if (action==='login'||action==='adminLogin') return jsonResponse(login_(doc,requestData,usersSheet));
    if (['getAll','getDashboardData','lookupPhone'].includes(action))
      syncContacts_(doc,usersSheet,waContacts_(doc));
    let result={success:false};
    if (action==='lookupPhone') {
      const phone=phone_(requestData.phone);
      const row=usersSheet.getDataRange().getValues().slice(1).find(r=>phone_(r[3])===phone);
      result=row?{success:true,user:mapRowToUser(row,[])}:{success:false};
    }
    else if (action === 'getUser') {
      const userId = String(requestData.id).trim();
      const allUsers = usersSheet.getDataRange().getValues();
      const row = allUsers.slice(1).find(r => String(r[0]) === userId);
      
      if (row) {
        result = { success: true, user: mapRowToUser(row, []) };
      } else {
        result = { success: false, error: "User not found." };
      }
    }

    else if (action === 'getHistory') {
      const userId = String(requestData.userId).trim();
      const history = getTransactionsForUser(txSheet, userId);
      result = { success: true, history: history };
    }

    else if (action === 'addStamp') {
      const userId = requestData.userId;
      const allUsers = usersSheet.getDataRange().getValues();
      const userIndex = allUsers.slice(1).findIndex(r => String(r[0]) === String(userId));

      if (userIndex === -1) {
        result = { success: false, error: "User not found." };
      } else {
        const realRow = userIndex + 2;
        const currentStamps = parseInt(allUsers[userIndex + 1][7] || 0); // stamps now col 7
        const maxStamps = parseInt(allUsers[userIndex + 1][8] || 10);    // maxStamps now col 8
        const totalStamps = parseInt(allUsers[userIndex + 1][10] || 0); // lifetime total, col 10 (0-indexed)

        const count = Number(requestData.count ?? 1);
        if (Number.isInteger(count) && count>0 && currentStamps+count<=maxStamps) {
          const newStampCount = currentStamps+count;
          const newTotalStamps = totalStamps+count;
          const config = getCheckpointConfiguration(doc);
          let newVoucher = null;
          const now = new Date();
          txSheet.appendRow(['tx-'+Utilities.getUuid(), userId, 'add', count, now.getTime(), now.toISOString()]);
          for (let n=currentStamps+1; n<=newStampCount; n++) {
            const checkpoint=checkIfCheckpoint(n, config);
            if (checkpoint) newVoucher=generateVoucher(doc,userId,n,checkpoint.reward);
          }
          usersSheet.getRange(realRow,8).setValue(newStampCount);
          usersSheet.getRange(realRow,11).setValue(newTotalStamps);
          SpreadsheetApp.flush();
          const history = getTransactionsForUser(txSheet, userId);
          const updatedRow = [...allUsers[userIndex + 1]];
          updatedRow[7] = newStampCount;
          updatedRow[10] = newTotalStamps;
          result = {
            success: true, 
            user: mapRowToUser(updatedRow, history),
            voucher: newVoucher // Include voucher if checkpoint reached
          };
        } else {
          result = { success: false, error: "Max stamps reached." };
        }
      }
    }
    
    else if (action === 'getAll') {
       const allUsers = usersSheet.getDataRange().getValues().slice(1);
       result = { success: true, users: allUsers.map(r => mapRowToUser(r, [])) };
    }

    // NEW: Get checkpoint configuration
    else if (action === 'getCheckpointConfig') {
      const configSheet = getOrCreateSheet(doc, 'CheckpointConfig', ['maxStamps', 'checkpoints']);
      const data = configSheet.getDataRange().getValues();
      
      if (data.length < 2) {
        // Return default configuration
        result = {
          success: true,
          config: {
            maxStamps: 10,
            checkpoints: [
              { stampCount: 3, reward: 'Free Lychee Tea' },
              { stampCount: 5, reward: 'diskon 15% off game' },
              { stampCount: 7, reward: 'Free french fries' },
              { stampCount: 10, reward: 'Free all day pass' }
            ]
          }
        };
      } else {
        const maxStamps = parseInt(data[1][0]) || 10;
        let checkpoints = [];
        try {
          checkpoints = JSON.parse(data[1][1] || '[]');
        } catch (e) {
          checkpoints = [];
        }
        
        result = {
          success: true,
          config: {
            maxStamps: maxStamps,
            checkpoints: checkpoints
          }
        };
      }
    }

    // NEW: Save checkpoint configuration
    else if (action === 'saveCheckpointConfig') {
      const configSheet = getOrCreateSheet(doc, 'CheckpointConfig', ['maxStamps', 'checkpoints']);
      const maxStamps = parseInt(requestData.maxStamps) || 10;
      const checkpoints = requestData.checkpoints || [];
      if (!Number.isInteger(maxStamps) || maxStamps<1 || maxStamps>100 || !Array.isArray(checkpoints) ||
          checkpoints.some(cp=>!Number.isInteger(cp.stampCount)||cp.stampCount<1||cp.stampCount>maxStamps||!String(cp.reward||'').trim()) ||
          new Set(checkpoints.map(cp=>cp.stampCount)).size!==checkpoints.length ||
          usersSheet.getDataRange().getValues().slice(1).some(r=>Number(r[7])>maxStamps))
        return jsonResponse({success:false,error:'Periksa batas dan hadiah stamp.'});
      
      // Clear existing data (except header)
      if (configSheet.getLastRow() > 1) {
        configSheet.deleteRows(2, configSheet.getLastRow() - 1);
      }
      
      if(usersSheet.getLastRow()>1) usersSheet.getRange(2,9,usersSheet.getLastRow()-1,1).setValue(maxStamps);
      // Add new configuration
      configSheet.appendRow([
        maxStamps,
        JSON.stringify(checkpoints)
      ]);
      SpreadsheetApp.flush();
      
      result = {
        success: true,
        config: {
          maxStamps: maxStamps,
          checkpoints: checkpoints
        }
      };
    }

    // NEW: Get user vouchers
    else if (action === 'getUserVouchers') {
      const userId = String(requestData.userId).trim();
      const vouchersSheet = getOrCreateSheet(doc, 'Vouchers', [
        'id', 'userId', 'checkpointStampCount', 'rewardName', 'createdAt', 'expiresAt', 'redeemedAt', 'status'
      ]);
      
      const allVouchers = vouchersSheet.getDataRange().getValues().slice(1);
      const userVouchers = allVouchers
        .filter(row => String(row[1]) === userId)
        .map(row => {
          const now = new Date();
          const expiresAt = new Date(row[5]);
          let status = row[7];
          
          // Auto-update expired vouchers
          if (status === 'active' && expiresAt < now) {
            status = 'expired';
          }
          
          return {
            id: row[0],
            userId: row[1],
            checkpointStampCount: parseInt(row[2]),
            rewardName: row[3],
            createdAt: row[4],
            expiresAt: row[5],
            redeemedAt: row[6] || null,
            status: status
          };
        });
      
      result = { success: true, vouchers: userVouchers };
    }

    // NEW: Redeem voucher
    else if (action === 'redeemVoucher') {
      const voucherId = String(requestData.voucherId).trim();
      const userId = String(requestData.userId).trim();
      
      const vouchersSheet = getOrCreateSheet(doc, 'Vouchers', [
        'id', 'userId', 'checkpointStampCount', 'rewardName', 'createdAt', 'expiresAt', 'redeemedAt', 'status'
      ]);
      
      const allVouchers = vouchersSheet.getDataRange().getValues();
      const voucherIndex = allVouchers.slice(1).findIndex(r => String(r[0]) === voucherId);
      
      if (voucherIndex === -1) {
        result = { success: false, error: "Voucher not found." };
      } else {
        const voucherRow = allVouchers[voucherIndex + 1];
        const voucherUserId = String(voucherRow[1]);
        const expiresAt = new Date(voucherRow[5]);
        const currentStatus = voucherRow[7];
        const now = new Date();
        
        // Validate ownership
        if (voucherUserId !== userId) {
          result = { success: false, error: "This voucher does not belong to you." };
        }
        // Check if already redeemed
        else if (currentStatus === 'redeemed') {
          result = { success: false, error: "This voucher has already been redeemed." };
        }
        // Check if expired
        else if (expiresAt < now || currentStatus === 'expired') {
          result = { success: false, error: "This voucher has expired." };
        }
        else {
          // Redeem the voucher
          const realRow = voucherIndex + 2;
          vouchersSheet.getRange(realRow, 7).setValue(now.toISOString()); // redeemedAt
          vouchersSheet.getRange(realRow, 8).setValue('redeemed'); // status
          
          // Log transaction
          txSheet.appendRow([
            'tx-' + Utilities.getUuid(),
            userId,
            'voucher_redeemed',
            1,
            now.getTime(),
            now.toISOString()
          ]);
          
          SpreadsheetApp.flush();
          
          result = {
            success: true,
            voucher: {
              id: voucherRow[0],
              userId: voucherRow[1],
              checkpointStampCount: parseInt(voucherRow[2]),
              rewardName: voucherRow[3],
              createdAt: voucherRow[4],
              expiresAt: voucherRow[5],
              redeemedAt: now.toISOString(),
              status: 'redeemed'
            }
          };
        }
      }
    }

    // Dashboard analytics
    else if (action === 'getDashboardData') {
      const allUsers = usersSheet.getDataRange().getValues().slice(1);
      const allTx = txSheet.getDataRange().getValues().slice(1);

      const now = new Date();
      const msPerDay = 24 * 60 * 60 * 1000;
      const msPerWeek = 7 * msPerDay;
      const oneMonthAgo = new Date(now.getTime() - 30 * msPerDay);

      // --- Total members ---
      const totalMembers = allUsers.length;

      // --- New members per week (last 8 weeks) ---
      const weeklyGrowth = [];
      for (let i = 7; i >= 0; i--) {
        const weekEnd = new Date(now.getTime() - i * msPerWeek);
        const weekStart = new Date(weekEnd.getTime() - msPerWeek);
        const count = allUsers.filter(function(row) {
          const createdAt = new Date(row[9]);
          return createdAt >= weekStart && createdAt < weekEnd;
        }).length;

        // Label: "Mar 10"
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        const label = months[weekStart.getMonth()] + ' ' + weekStart.getDate();
        weeklyGrowth.push({ label: label, count: count });
      }

      // --- Last stamp activity per user ---
      const lastStampPerUser = {};
      allTx.filter(function(r) { return r[2] === 'add'; }).forEach(function(r) {
        const userId = String(r[1]);
        const ts = Number(r[4]);
        if (!lastStampPerUser[userId] || ts > lastStampPerUser[userId]) {
          lastStampPerUser[userId] = ts;
        }
      });

      // --- At-risk customers: no stamp activity in last 30 days ---
      const atRiskUsers = allUsers
        .filter(function(row) {
          const userId = String(row[0]);
          const lastStamp = lastStampPerUser[userId];
          if (!lastStamp) return true; // never received a stamp
          return new Date(lastStamp) < oneMonthAgo;
        })
        .map(function(row) {
          const userId = String(row[0]);
          const lastTs = lastStampPerUser[userId] || null;
          return {
            id: userId,
            name: row[1],
            phone: row[3],
            stamps: parseInt(row[7] || 0),
            lastStampAt: lastTs ? new Date(lastTs).toISOString() : null,
            daysSinceLastStamp: lastTs ? Math.floor((now.getTime() - lastTs) / msPerDay) : null
          };
        })
        .sort(function(a, b) {
          // Sort: never-stamped first, then longest inactive
          if (!a.lastStampAt && !b.lastStampAt) return 0;
          if (!a.lastStampAt) return -1;
          if (!b.lastStampAt) return 1;
          return (b.daysSinceLastStamp || 0) - (a.daysSinceLastStamp || 0);
        });

      // --- Active members breakdown: new (<1 month join) vs veteran (>1 month join) ---
      const activeUsers = allUsers.filter(function(row) {
        const userId = String(row[0]);
        const lastStamp = lastStampPerUser[userId];
        if (!lastStamp) return false;
        return new Date(lastStamp) >= oneMonthAgo;
      });
      const newActiveCount = activeUsers.filter(function(row) {
        return new Date(row[9]) >= oneMonthAgo;
      }).length;
      const veteranActiveCount = activeUsers.filter(function(row) {
        return new Date(row[9]) < oneMonthAgo;
      }).length;

      // --- Daily member registrations for last 56 days (8 weeks x 7 days) ---
      const dailyGrowth = [];
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      for (let i = 55; i >= 0; i--) {
        const dayEnd = new Date(now.getTime() - i * msPerDay);
        const dayStart = new Date(dayEnd.getTime() - msPerDay);
        const count = allUsers.filter(function(row) {
          const createdAt = new Date(row[9]);
          return createdAt >= dayStart && createdAt < dayEnd;
        }).length;
        dailyGrowth.push({
          date: months[dayStart.getMonth()] + ' ' + dayStart.getDate(),
          count: count
        });
      }

      // --- Cumulative member count per week ---
      const cumulativeGrowth = [];
      for (let i = 7; i >= 0; i--) {
        const weekEnd = new Date(now.getTime() - i * msPerWeek);
        const count = allUsers.filter(function(row) {
          return new Date(row[9]) < weekEnd;
        }).length;
        cumulativeGrowth.push({ label: weeklyGrowth[7 - i].label, count: count });
      }

      // --- Referral Performance ---
      // row[5] = referralCode (admin code used when registering)
      const referralCount = {};
      allUsers.forEach(function(row) {
        const code = String(row[5] || '').trim();
        if (code) {
          referralCount[code] = (referralCount[code] || 0) + 1;
        }
      });
      const referralLeaderboard = Object.keys(referralCount)
        .map(function(code) { return { code: code, count: referralCount[code] }; })
        .sort(function(a, b) { return b.count - a.count; })
        .slice(0, 10);

      const totalReferred = allUsers.filter(function(row) {
        return String(row[5] || '').trim() !== '';
      }).length;

      // Monthly referral count — starting from Feb 2026 (app launch)
      const mnthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const refAppStart = new Date(2026, 1, 1); // Feb 1, 2026
      const monthlyReferrals = [];
      const monthlyLeaderboards = {}; // { "Feb 26": [{code, count}, ...], ... }

      var cursor = new Date(refAppStart);
      while (cursor <= now) {
        var mStart = new Date(cursor);
        var mEnd   = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
        var mLabel = mnthNames[mStart.getMonth()] + ' ' + String(mStart.getFullYear()).slice(2);

        // Count total referred this month
        var mCount = allUsers.filter(function(row) {
          var hasRef = String(row[5] || '').trim() !== '';
          var created = new Date(row[9]);
          return hasRef && created >= mStart && created < mEnd;
        }).length;
        monthlyReferrals.push({ label: mLabel, count: mCount });

        // Per-referral-code breakdown for this month
        var codeTally = {};
        allUsers.forEach(function(row) {
          var code = String(row[5] || '').trim();
          if (!code) return;
          var created = new Date(row[9]);
          if (created >= mStart && created < mEnd) {
            codeTally[code] = (codeTally[code] || 0) + 1;
          }
        });
        monthlyLeaderboards[mLabel] = Object.keys(codeTally)
          .map(function(c) { return { code: c, count: codeTally[c] }; })
          .sort(function(a, b) { return b.count - a.count; });

        cursor = mEnd; // advance to next month
      }

      // --- Birthday ---
      const todayMonth = Number(Utilities.formatDate(now,'Asia/Jakarta','MM'));
      const todayDay = Number(Utilities.formatDate(now,'Asia/Jakarta','dd'));

      var birthdayToday = [];
      var birthdayThisMonth = [];

      allUsers.forEach(function(row) {
        // Use formatDate() to handle cases where Google Sheets stores the value
        // as a Date object (auto-converted from a date string), which would produce
        // an unrecognizable format if coerced via String() directly.
        const rawBirth = formatDate(row[6]).trim();
        if (!rawBirth) return;

        // birthDate stored as YYYY-MM-DD or DD/MM/YYYY or similar
        var bMonth = null, bDay = null;
        // Try YYYY-MM-DD
        var isoMatch = rawBirth.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (isoMatch) {
          bMonth = parseInt(isoMatch[2]);
          bDay = parseInt(isoMatch[3]);
        } else {
          // Try DD/MM/YYYY or DD-MM-YYYY
          var dmyMatch = rawBirth.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
          if (dmyMatch) {
            bDay = parseInt(dmyMatch[1]);
            bMonth = parseInt(dmyMatch[2]);
          }
        }

        if (!bMonth || !bDay) return;

        const person = {
          id: row[0],
          name: row[1],
          phone: row[3],
          birthDate: rawBirth,
          birthDay: bDay,
          birthMonth: bMonth
        };

        if (bMonth === todayMonth && bDay === todayDay) {
          birthdayToday.push(person);
        }
        if (bMonth === todayMonth) {
          birthdayThisMonth.push(person);
        }
      });

      // Sort this-month birthdays by day
      birthdayThisMonth.sort(function(a, b) { return a.birthDay - b.birthDay; });

      result = {
        success: true,
        data: {
          totalMembers: totalMembers,
          atRiskCount: atRiskUsers.length,
          newActiveCount: newActiveCount,
          veteranActiveCount: veteranActiveCount,
          weeklyGrowth: weeklyGrowth,
          dailyGrowth: dailyGrowth,
          cumulativeGrowth: cumulativeGrowth,
          atRiskUsers: atRiskUsers.slice(0, 50),
          referralLeaderboard: referralLeaderboard,
          totalReferred: totalReferred,
          monthlyReferrals: monthlyReferrals,
          monthlyLeaderboards: monthlyLeaderboards,
          birthdayToday: birthdayToday,
          birthdayThisMonth: birthdayThisMonth
        }
      };
    }

    // Voucher statistics for admin dashboard
    else if (action === 'getVoucherStats') {
      const vouchersSheet = getOrCreateSheet(doc, 'Vouchers', [
        'id', 'userId', 'checkpointStampCount', 'rewardName', 'createdAt', 'expiresAt', 'redeemedAt', 'status'
      ]);
      const allVouchers = vouchersSheet.getDataRange().getValues().slice(1);
      const now = new Date();
      const msPerDay = 24 * 60 * 60 * 1000;
      const sevenDaysLater = new Date(now.getTime() + 7 * msPerDay);

      // Build user lookup map from Users sheet
      const allUsersData = usersSheet.getDataRange().getValues().slice(1);
      const userMap = {};
      allUsersData.forEach(function(uRow) {
        const uid = String(uRow[0]).trim();
        userMap[uid] = {
          name:  String(uRow[1] || '').trim(),
          phone: String(uRow[3] || '').trim()
        };
      });

      let activeCount = 0, redeemedCount = 0, expiredCount = 0;
      const rewardMap = {}; // { rewardName: { active, redeemed, expired } }
      const nearlyExpiring = []; // active vouchers expiring within 7 days

      allVouchers.forEach(function(row) {
        const rewardName = String(row[3] || 'Unknown').trim();
        const expiresAt = new Date(row[5]);
        let status = String(row[7] || 'active');
        if (status === 'active' && expiresAt < now) status = 'expired';

        if (!rewardMap[rewardName]) rewardMap[rewardName] = { active: 0, redeemed: 0, expired: 0 };

        if (status === 'active')    { activeCount++;   rewardMap[rewardName].active++; }
        else if (status === 'redeemed') { redeemedCount++; rewardMap[rewardName].redeemed++; }
        else if (status === 'expired')  { expiredCount++;  rewardMap[rewardName].expired++; }

        // Collect nearly-expiring active vouchers (expire within 7 days from now)
        if (status === 'active' && expiresAt >= now && expiresAt <= sevenDaysLater) {
          const userId = String(row[1]).trim();
          const user   = userMap[userId] || { name: 'Unknown', phone: '-' };
          const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / msPerDay);
          nearlyExpiring.push({
            voucherId:   String(row[0]),
            userId:      userId,
            userName:    user.name,
            userPhone:   user.phone,
            rewardName:  rewardName,
            expiresAt:   expiresAt.toISOString(),
            daysLeft:    daysLeft
          });
        }
      });

      // Sort nearly-expiring by soonest expiry first
      nearlyExpiring.sort(function(a, b) { return a.daysLeft - b.daysLeft; });

      // Build sorted distribution array (by total, descending)
      const distribution = Object.keys(rewardMap).map(function(name) {
        const d = rewardMap[name];
        return { name: name, active: d.active, redeemed: d.redeemed, expired: d.expired, total: d.active + d.redeemed + d.expired };
      }).sort(function(a, b) { return b.total - a.total; });

      result = {
        success: true,
        stats: {
          active: activeCount,
          redeemed: redeemedCount,
          expired: expiredCount,
          total: activeCount + redeemedCount + expiredCount,
          distribution: distribution,
          nearlyExpiring: nearlyExpiring
        }
      };
    }

    // Get admin list
    else if (action === 'getAdminList') {
      const adminSheet = getOrCreateSheet(doc, 'AdminList', ['id', 'name', 'code']);
      const allRows = adminSheet.getDataRange().getValues().slice(1);
      const admins = allRows
        .filter(function(row) { return String(row[0]).trim() !== ''; })
        .map(function(row) {
          return {
            id: String(row[0]),
            name: String(row[1]),
            code: String(row[2])
          };
        });
      result = { success: true, admins: admins };
    }

    // Save admin list
    else if (action === 'saveAdminList') {
      const adminSheet = getOrCreateSheet(doc, 'AdminList', ['id', 'name', 'code']);
      const admins = requestData.admins || [];

      // Clear existing data (except header)
      if (adminSheet.getLastRow() > 1) {
        adminSheet.deleteRows(2, adminSheet.getLastRow() - 1);
      }

      // Append each admin
      admins.forEach(function(admin) {
        adminSheet.appendRow([
          safe_(admin.id) || Utilities.getUuid(),
          safe_(admin.name),
          safe_(admin.code)
        ]);
      });
      SpreadsheetApp.flush();

      result = { success: true, admins: admins };
    }

    // Get all transactions (for admin download logs)
    else if (action === 'getTransactions') {
      const allUsers = usersSheet.getDataRange().getValues().slice(1);
      // Build a map of userId -> userName for enrichment
      const userMap = {};
      allUsers.forEach(function(row) {
        userMap[String(row[0])] = String(row[1]);
      });

      const allTx = txSheet.getDataRange().getValues().slice(1);
      allTx.sort(function(a, b) { return b[4] - a[4]; }); // newest first

      const transactions = allTx.map(function(r) {
        return {
          id: r[0],
          userId: r[1],
          userName: userMap[String(r[1])] || '',
          type: r[2],
          amount: Number(r[3]),
          timestamp: Number(r[4]),
          dateString: r[5]
        };
      });

      result = { success: true, transactions: transactions };
    }

    // Reset stamps to 0 (after reward redemption)
    else if (action === 'resetStamps') {
      const userId = requestData.userId;
      const allUsers = usersSheet.getDataRange().getValues();
      const userIndex = allUsers.slice(1).findIndex(r => String(r[0]) === String(userId));

      if (userIndex === -1) {
        result = { success: false, error: "User not found." };
      } else {
        const realRow = userIndex + 2;
        usersSheet.getRange(realRow, 8).setValue(0); // reset currentStamps (col 8, 1-indexed)
        const now = new Date();
        txSheet.appendRow(['tx-' + Utilities.getUuid(), userId, 'reset', 0, now.getTime(), now.toISOString()]);
        SpreadsheetApp.flush();

        const updatedRow = [...allUsers[userIndex + 1]];
        updatedRow[7] = 0; // stamps index in row
        const history = getTransactionsForUser(txSheet, userId);
        result = { success: true, user: mapRowToUser(updatedRow, history) };
      }
    }


    // Get WhatsApp message templates
    else if (action === 'getWATemplates') {
      const tplSheet = getOrCreateSheet(doc, 'WATemplates', ['key', 'template']);
      const rows = tplSheet.getDataRange().getValues().slice(1);
      const templates = {};
      rows.forEach(function(r) {
        if (String(r[0]).trim()) templates[String(r[0]).trim()] = String(r[1] || '');
      });
      result = { success: true, templates: templates };
    }

    // Save WhatsApp message templates
    else if (action === 'saveWATemplates') {
      const tplSheet = getOrCreateSheet(doc, 'WATemplates', ['key', 'template']);
      const templates = requestData.templates || {};
      // Clear existing rows (keep header)
      if (tplSheet.getLastRow() > 1) {
        tplSheet.deleteRows(2, tplSheet.getLastRow() - 1);
      }
      Object.keys(templates).forEach(function(key) {
        tplSheet.appendRow([safe_(key), safe_(templates[key])]);
      });
      SpreadsheetApp.flush();
      result = { success: true, templates: templates };
    }

    else {
      result = { success: false, error: "Unknown action" };
    }

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({ success: false, error: 'Layanan Loyalink sedang tidak tersedia.' });
  } finally {
    SpreadsheetApp.flush(); lock.releaseLock();
  }
}

function formatDate(val) {
  if (!val) return '';
  if (val instanceof Date) {
      var y = val.getFullYear();
      var m = ('0' + (val.getMonth() + 1)).slice(-2);
      var d = ('0' + val.getDate()).slice(-2);
      return y + '-' + m + '-' + d;
  }
  return String(val).trim();
}

function getOrCreateSheet(doc, name, headers) {
  let sheet = doc.getSheetByName(name);
  if (!sheet) {
    sheet = doc.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    
    // NEW: Initialize CheckpointConfig with default data
    if (name === 'CheckpointConfig') {
      sheet.appendRow([
        10,
        JSON.stringify([
          { stampCount: 3, reward: 'Free Lychee Tea' },
          { stampCount: 5, reward: 'Diskon 15% off game' },
          { stampCount: 7, reward: 'Free french fries' },
          { stampCount: 10, reward: 'Free All days pass' }
        ])
      ]);
    }
    // AdminList starts empty — admins are added via the admin panel
  }
  return sheet;
}

function getTransactionsForUser(sheet, userId) {
  const allTx = sheet.getDataRange().getValues().slice(1);
  const userTx = allTx.filter(r => String(r[1]) === String(userId));
  userTx.sort((a, b) => b[4] - a[4]);
  return userTx.map(r => ({
    id: r[0],
    timestamp: Number(r[4]),
    type: r[2],
    amount: Number(r[3])
  }));
}

function mapRowToUser(row, history) {
  return {
    id: row[0],
    username: String(row[3]),
    name: row[1],
    email: row[2],
    phone: row[3],
    address: row[4],
    referralCode: row[5] || '',      // NEW: Admin referral code
    birthDate: formatDate(row[6]),   // shifted from 5 -> 6
    stamps: parseInt(row[7] || 0),   // shifted from 6 -> 7
    maxStamps: parseInt(row[8] || 10), // shifted from 7 -> 8
    createdAt: row[9] || new Date().toISOString(), // shifted from 8 -> 9
    totalStamps: parseInt(row[10] || 0), // lifetime stamps earned, never reset
    history: history
  };
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// ========== VOUCHER HELPER FUNCTIONS ==========

/**
 * Check if a stamp count is a checkpoint
 */
function checkIfCheckpoint(stampCount, checkpointConfig) {
  if (!checkpointConfig || !checkpointConfig.checkpoints) return null;
  const checkpoint = checkpointConfig.checkpoints.find(cp => cp.stampCount === stampCount);
  return checkpoint || null;
}

/**
 * Generate a voucher for a user when they reach a checkpoint
 */
function generateVoucher(doc, userId, stampCount, rewardName) {
  const vouchersSheet = getOrCreateSheet(doc, 'Vouchers', [
    'id', 'userId', 'checkpointStampCount', 'rewardName', 'createdAt', 'expiresAt', 'redeemedAt', 'status'
  ]);
  
  const now = new Date();
  const expiresAt = calculateExpiryDate(now, 30); // 30 days expiry
  const voucherId = 'voucher-' + now.getTime() + '-' + Math.random().toString(36).substr(2, 9);
  
  const voucherRow = [
    voucherId,
    userId,
    stampCount,
    safe_(rewardName),
    now.toISOString(),
    expiresAt.toISOString(),
    '', // redeemedAt - empty initially
    'active'
  ];
  
  vouchersSheet.appendRow(voucherRow);
  
  // Log transaction
  const txSheet = getOrCreateSheet(doc, 'Transactions', [
    'id', 'userId', 'type', 'amount', 'timestamp', 'dateString'
  ]);
  txSheet.appendRow([
    'tx-' + Utilities.getUuid(),
    userId,
    'voucher_earned',
    1,
    now.getTime(),
    now.toISOString()
  ]);
  
  SpreadsheetApp.flush();
  
  return {
    id: voucherId,
    userId: userId,
    checkpointStampCount: stampCount,
    rewardName: rewardName,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    redeemedAt: null,
    status: 'active'
  };
}

/**
 * Calculate expiry date (default 30 days from now)
 */
function calculateExpiryDate(fromDate, days) {
  const expiry = new Date(fromDate);
  expiry.setDate(expiry.getDate() + days);
  return expiry;
}

/**
 * Get checkpoint configuration
 */
function getCheckpointConfiguration(doc) {
  const configSheet = getOrCreateSheet(doc, 'CheckpointConfig', ['maxStamps', 'checkpoints']);
  const data = configSheet.getDataRange().getValues();
  
  if (data.length < 2) {
    return {
      maxStamps: 10,
      checkpoints: [
        { stampCount: 3, reward: 'Free Lychee Tea' },
        { stampCount: 5, reward: 'diskon 15% off game' },
        { stampCount: 7, reward: 'Free french fries' },
        { stampCount: 10, reward: 'Free all day pass' }
      ]
    };
  }
  
  const maxStamps = parseInt(data[1][0]) || 10;
  let checkpoints = [];
  try {
    checkpoints = JSON.parse(data[1][1] || '[]');
  } catch (e) {
    checkpoints = [];
  }
  
  return { maxStamps, checkpoints };
}

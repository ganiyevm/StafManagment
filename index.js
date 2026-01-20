const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

// --- SOZLAMALAR ---
const username = 'admin';
const password = 'Spacoom5666'; 
const deviceIP = '192.168.1.252';
const devicePort = 80;
// ------------------

function calculateDigestResponse(method, uri, realm, nonce, username, password) {
  const ha1 = crypto.createHash('md5').update(`${username}:${realm}:${password}`).digest('hex');
  const ha2 = crypto.createHash('md5').update(`${method}:${uri}`).digest('hex');
  const response = crypto.createHash('md5').update(`${ha1}:${nonce}:${ha2}`).digest('hex');
  return response;
}

const sendRequest = (path, method, body = '') => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: deviceIP,
      port: devicePort,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        if (res.statusCode === 401) {
          const authHeader = res.headers['www-authenticate'];
          if (authHeader && authHeader.includes('Digest')) {
            const realmMatch = authHeader.match(/realm="([^"]*)"/);
            const nonceMatch = authHeader.match(/nonce="([^"]*)"/);
            const realm = realmMatch ? realmMatch[1].replace(/"/g, '') : '';
            const nonce = nonceMatch ? nonceMatch[1].replace(/"/g, '') : '';
            
            const digestResponse = calculateDigestResponse(method, path, realm, nonce, username, password);
            const auth = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${path}", response="${digestResponse}"`;

            const newOptions = { ...options, headers: { ...options.headers, Authorization: auth } };
            const retryReq = http.request(newOptions, (r) => {
              let d = '';
              r.on('data', (c) => d += c);
              r.on('end', () => resolve({ status: r.statusCode, data: d }));
            });
            retryReq.on('error', reject);
            retryReq.write(body);
            retryReq.end();
          } else {
            reject(new Error('Auth failed'));
          }
        } else {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
};

// YANGI YONDASHUV: Avval User, keyin Face Library
async function addUserComplete(employeeNo, name, imagePath) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`   USER QO'SHISH: ${name} (ID: ${employeeNo})`);
  console.log("=".repeat(70));

  // 1. USER QO'SHISH
  console.log("\n📝 1-QADAM: User yaratish...");
  const userBody = JSON.stringify({
    UserInfo: {
      employeeNo: employeeNo,
      name: name,
      userType: "normal",
      Valid: { 
        enable: true, 
        beginTime: "2025-01-01T00:00:00", 
        endTime: "2035-01-01T23:59:59" 
      },
      doorRight: "1",
      RightPlan: [{ doorNo: 1, planTemplateNo: "1" }]
    }
  });

  let result = await sendRequest('/ISAPI/AccessControl/UserInfo/Record?format=json', 'POST', userBody);
  let json = JSON.parse(result.data);
  
  if (json.statusCode !== 1) {
    console.log("❌ User yaratilmadi:", json.statusString);
    return false;
  }
  console.log("✅ User yaratildi!");

  // 2 soniya kutish
  await new Promise(resolve => setTimeout(resolve, 2000));

  // 2. RASM YUKLASH (BARCHA FORMATLAR)
  console.log("\n📸 2-QADAM: Rasm yuklash...");
  
  const imageBuffer = fs.readFileSync(imagePath);
  let base64Image = imageBuffer.toString('base64');
  
  if (base64Image.includes("base64,")) {
    base64Image = base64Image.split("base64,")[1];
  }

  const sizeKB = Math.round(base64Image.length / 1024);
  console.log(`   Fayl: ${imagePath}`);
  console.log(`   Hajm: ${sizeKB} KB`);

  // FORMAT 1: faceURL data:image prefiksi BILAN
  console.log("\n🔄 Format 1: faceURL (data:image/jpeg;base64,...)");
  let faceBody = JSON.stringify({
    faceLibType: "blackFD",
    FDID: "1",
    FPID: employeeNo,
    employeeNo: employeeNo,
    faceURL: `data:image/jpeg;base64,${base64Image}`
  });

  result = await sendRequest('/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json', 'POST', faceBody);
  json = JSON.parse(result.data);
  
  if (json.statusCode === 1) {
    console.log("✅ Format 1 ishladi!");
    return true;
  }
  console.log(`   ❌ ${json.errorMsg || json.statusString}`);

  // FORMAT 2: faceURL PREFIKSIZ
  console.log("\n🔄 Format 2: faceURL (faqat base64)");
  faceBody = JSON.stringify({
    faceLibType: "blackFD",
    FDID: "1",
    FPID: employeeNo,
    employeeNo: employeeNo,
    faceURL: base64Image
  });

  result = await sendRequest('/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json', 'POST', faceBody);
  json = JSON.parse(result.data);
  
  if (json.statusCode === 1) {
    console.log("✅ Format 2 ishladi!");
    return true;
  }
  console.log(`   ❌ ${json.errorMsg || json.statusString}`);

  // FORMAT 3: facePicture obyekt
  console.log("\n🔄 Format 3: facePicture obyekt");
  faceBody = JSON.stringify({
    faceLibType: "blackFD",
    FDID: "1",
    FPID: employeeNo,
    employeeNo: employeeNo,
    facePicture: {
      data: base64Image
    }
  });

  result = await sendRequest('/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json', 'POST', faceBody);
  json = JSON.parse(result.data);
  
  if (json.statusCode === 1) {
    console.log("✅ Format 3 ishladi!");
    return true;
  }
  console.log(`   ❌ ${json.errorMsg || json.statusString}`);

  // FORMAT 4: Binary multipart (eng ishonchli)
  console.log("\n🔄 Format 4: Multipart/form-data yuklash");
  const uploaded = await uploadMultipart(employeeNo, imagePath);
  
  if (uploaded) {
    console.log("✅ Format 4 ishladi!");
    return true;
  }

  console.log("\n❌ Hech bir format ishlamadi!");
  return false;
}

// Multipart file upload
async function uploadMultipart(employeeNo, imagePath) {
  const boundary = '----HikvisionBoundary' + Date.now();
  const imageBuffer = fs.readFileSync(imagePath);
  
  // Multipart body qurish
  const parts = [];
  
  // Part 1: FaceDataRecord JSON
  parts.push(`--${boundary}\r\n`);
  parts.push(`Content-Disposition: form-data; name="FaceDataRecord"\r\n`);
  parts.push(`Content-Type: application/json\r\n\r\n`);
  parts.push(JSON.stringify({
    faceLibType: "blackFD",
    FDID: "1",
    FPID: employeeNo,
    employeeNo: employeeNo
  }));
  parts.push(`\r\n`);
  
  // Part 2: Image file
  parts.push(`--${boundary}\r\n`);
  parts.push(`Content-Disposition: form-data; name="FaceImage"; filename="face.jpg"\r\n`);
  parts.push(`Content-Type: image/jpeg\r\n\r\n`);
  
  const header = Buffer.from(parts.join(''));
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  const body = Buffer.concat([header, imageBuffer, footer]);

  return new Promise((resolve, reject) => {
    const options = {
      hostname: deviceIP,
      port: devicePort,
      path: '/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json',
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        if (res.statusCode === 401) {
          const authHeader = res.headers['www-authenticate'];
          if (authHeader && authHeader.includes('Digest')) {
            const realmMatch = authHeader.match(/realm="([^"]*)"/);
            const nonceMatch = authHeader.match(/nonce="([^"]*)"/);
            const realm = realmMatch ? realmMatch[1].replace(/"/g, '') : '';
            const nonce = nonceMatch ? nonceMatch[1].replace(/"/g, '') : '';
            
            const digestResponse = calculateDigestResponse('POST', options.path, realm, nonce, username, password);
            const auth = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${options.path}", response="${digestResponse}"`;

            options.headers.Authorization = auth;
            const retryReq = http.request(options, (r) => {
              let d = '';
              r.on('data', (c) => d += c);
              r.on('end', () => {
                try {
                  const json = JSON.parse(d);
                  if (r.statusCode === 200 && json.statusCode === 1) {
                    resolve(true);
                  } else {
                    console.log(`   ❌ ${json.errorMsg || json.statusString}`);
                    resolve(false);
                  }
                } catch (e) {
                  console.log(`   ❌ Parse error:`, d.substring(0, 100));
                  resolve(false);
                }
              });
            });
            retryReq.on('error', reject);
            retryReq.write(body);
            retryReq.end();
          } else {
            resolve(false);
          }
        } else {
          try {
            const json = JSON.parse(data);
            if (res.statusCode === 200 && json.statusCode === 1) {
              resolve(true);
            } else {
              console.log(`   ❌ ${json.errorMsg || json.statusString}`);
              resolve(false);
            }
          } catch (e) {
            console.log(`   ❌ Parse error:`, data.substring(0, 100));
            resolve(false);
          }
        }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// Tekshirish funksiyasi
async function verifyUser(employeeNo) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`   TEKSHIRISH: User ${employeeNo}`);
  console.log("=".repeat(70));

  // UserInfo tekshirish
  const userResult = await sendRequest(
    `/ISAPI/AccessControl/UserInfo/Search?format=json`, 
    'POST', 
    JSON.stringify({
      UserInfoSearchCond: {
        searchID: "1",
        maxResults: 30,
        searchResultPosition: 0,
        EmployeeNoList: [{ employeeNo: employeeNo }]
      }
    })
  );
  
  const userJson = JSON.parse(userResult.data);
  console.log("\n👤 UserInfo:");
  if (userJson.UserInfoSearch.numOfMatches > 0) {
    console.log("✅ User mavjud");
    console.log(JSON.stringify(userJson, null, 2));
  } else {
    console.log("❌ User topilmadi");
  }

  // Face Library tekshirish
  const faceResult = await sendRequest(
    `/ISAPI/Intelligent/FDLib/FDSearch?format=json&FDID=1&faceLibType=blackFD`, 
    'POST',
    JSON.stringify({
      searchResultPosition: 0,
      maxResults: 30,
      faceLibType: "blackFD",
      FDID: "1",
      FPID: employeeNo
    })
  );
  
  const faceJson = JSON.parse(faceResult.data);
  console.log("\n📸 Face Library:");
  if (faceJson.numOfMatches > 0) {
    console.log("✅ Rasm mavjud");
    console.log(JSON.stringify(faceJson, null, 2));
  } else {
    console.log("❌ Rasm topilmadi");
  }
}

// --- ISHGA TUSHIRISH ---
(async () => {
  try {
    const userID = '3005';
    const userName = 'Test User 3005';
    const imagePath = './uploads/resized_image.jpg';

    // User va rasm qo'shish
    const success = await addUserComplete(userID, userName, imagePath);

    if (success) {
      // 3 soniya kutish
      console.log("\n⏳ 3 soniya kutilmoqda...");
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Tekshirish
      await verifyUser(userID);
    }

  } catch (error) {
    console.error('\n❌ Xato:', error.message);
  }
})();
const http = require('http');
const crypto = require('crypto');
const fs = require('fs'); // Файллар билан ишлаш учун модуль

// Login маълумотлари
const username = 'admin';
const password = 'Spacoom5666';
const deviceIP = '192.168.1.252';
const devicePort = 80;

// Digest Authentication параметрларини ҳисоблаш
function calculateDigestResponse(method, uri, realm, nonce, username, password) {
  const ha1 = crypto.createHash('md5').update(`${username}:${realm}:${password}`).digest('hex');
  const ha2 = crypto.createHash('md5').update(`${method}:${uri}`).digest('hex');
  const response = crypto.createHash('md5').update(`${ha1}:${nonce}:${ha2}`).digest('hex');
  return response;
}

// Функция: HTTP сўров юбориш (Digest Authentication билан)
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

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        if (res.statusCode === 401) {
          const authHeader = res.headers['www-authenticate'];
          if (authHeader) {
            const realmMatch = authHeader.match(/realm="([^"]+)"/);
            const nonceMatch = authHeader.match(/nonce="([^"]+)"/);
            const realm = realmMatch ? realmMatch[1] : '';
            const nonce = nonceMatch ? nonceMatch[1] : '';

            const digestResponse = calculateDigestResponse(method, path, realm, nonce, username, password);
            const auth = `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${path}", response="${digestResponse}"`;

            const newOptions = {
              ...options,
              headers: {
                ...options.headers,
                Authorization: auth,
              },
            };

            const retryReq = http.request(newOptions, (retryRes) => {
              let retryData = '';

              retryRes.on('data', (chunk) => {
                retryData += chunk;
              });

              retryRes.on('end', () => {
                resolve({ status: retryRes.statusCode, data: retryData });
              });
            });

            retryReq.on('error', (err) => {
              reject(err);
            });

            retryReq.write(body);
            retryReq.end();
          } else {
            reject(new Error('Authentication header not found'));
          }
        } else {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.write(body);
    req.end();
  });
};

// Функция: Фойдаланувчи қўшиш (JSON)
async function addUser(employeeNo, name) {
  const jsonBody = JSON.stringify({
    UserInfo: {
      employeeNo: employeeNo,
      name: name,
      userType: "normal",
      Valid: {
        enable: true,
        beginTime: "2020-01-01T00:00:00",
        endTime: "2030-12-31T23:59:59",
      },
      doorRight: "1",
      RightPlan: [
        {
          doorNo: 1,
          planTemplateNo: "1",
        },
      ],
    },
  });

  try {
    const result = await sendRequest('/ISAPI/AccessControl/UserInfo/Record?format=json', 'POST', jsonBody);
    console.log('✅ Фойдаланувчи қўшилди:', result.data);
    return result;
  } catch (error) {
    console.error('❌ Хатолик (Add User):', error.message);
    throw error;
  }
}

// Функция: Фойдаланувчига расм қўшиш (JSON)
async function addFace(employeeNo, imagePath) {
  try {
    if (!fs.existsSync(imagePath)) {
      console.error('❌ Расм топилмади:', imagePath);
      return;
    }

    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64').replace(/\r?\n|\r/g, '');

    const jsonBody = JSON.stringify({
      FaceInfo: {
        employeeNo: employeeNo,
        faceData: base64Image,
      },
    });

    const result = await sendRequest('/ISAPI/AccessControl/FaceInfo/Record?format=json', 'POST', jsonBody);

    console.log('📥 addFace жавоб:', result.status);
    try {
      const parsed = JSON.parse(result.data);
      console.log('📦 addFace JSON:', parsed);
    } catch (e) {
      console.log('⚠️ addFace raw:', result.data);
    }

    return result;
  } catch (error) {
    console.error('❌ Хатолик (Add Face):', error.message);
    throw error;
  }
}


// Функция: Фойдаланувчи ва расм қўшиш (Бирлаштирилган)
async function addUserWithFace(employeeNo, name, imagePath) {
  try {
    // 1-қадам: Фойдаланувчи қўшиш
    await addUser(employeeNo, name);
    // 2-қадам: Фойдаланувчига расм қўшиш
    await addFace(employeeNo, imagePath);
    console.log(`📸 Фойдаланувчи ва расм мувоффақиятли қўшилди: ${employeeNo} - ${name}`);
  } catch (error) {
    console.error('❌ Хатолик (Add User with Face):', error.message);
    throw error;
  }
}






// Функцияларни синаш учун мисол
(async () => {
  try {
    // Фойдаланувчи ва расм қўшиш
    await addUserWithFace('0081', 'rasmch', './uploads/resized_image.jpg')
  
  } catch (error) {
    console.error('Тестда хатолик:', error.message);
  }
})();
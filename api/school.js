const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const token=()=>crypto.randomBytes(32).toString('hex');
const code=(prefix='')=>prefix+crypto.randomBytes(5).toString('hex').toUpperCase();
const pin=()=>String(crypto.randomInt(100000,1000000));
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const clean=(v,n=100)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>n)fail('請確認輸入內容');return v.trim();};
const eq=v=>'eq.'+v;
async function db(table,method='GET',query={},body){const u=new URL(process.env.SUPABASE_URL+'/rest/v1/'+table);for(const [k,v] of Object.entries(query))u.searchParams.set(k,v);const key=process.env.SUPABASE_SERVICE_ROLE_KEY;const r=await fetch(u,{method,headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body)});const data=await r.json().catch(()=>null);if(!r.ok){console.error('DB error',r.status,data?.code);fail(r.status===409?'資料已存在（座號、帳號或作業可能重複）':'資料庫操作失敗，請確認設定或稍後再試',r.status===409?409:500);}return data;}
const get=(t,q)=>db(t,'GET',q);const add=(t,b)=>db(t,'POST',{},b);const patch=(t,q,b)=>db(t,'PATCH',q,b);const del=(t,q)=>db(t,'DELETE',q);const rpc=(t,b)=>add('rpc/'+t,b);
const one=async(t,q)=>(await get(t,q))[0];
const passwordHash=p=>{const salt=crypto.randomBytes(16).toString('hex');return salt+':'+crypto.scryptSync(p,salt,64).toString('hex');};
function verify(p,h){if(typeof p!=='string'||p.length>128||!h)return false;const [salt,key]=h.split(':');return crypto.timingSafeEqual(Buffer.from(key,'hex'),crypto.scryptSync(p,salt,64));}
const publicUser=u=>({id:u.id,login:u.login,name:u.name,role:u.role});
const safeAssignment=a=>({...a,questions:a.questions.map(({text,options})=>({text,options}))});
const details=(a,s)=>({...safeAssignment(a),submission:s||null,...(s?{questions:a.questions}: {})});
const ids=a=>'in.('+a.join(',')+')';
async function session(req,res,u){const t=token();await add('edu_sessions',{token:hash(t),user_id:u.id,expires:new Date(Date.now()+7*864e5).toISOString()});res.setHeader('Set-Cookie',`edu_session=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`);return publicUser(u);}
async function teacherClass(u,id){const c=await one('edu_classes',{id:eq(id),teacher_id:eq(u.id)});if(!c)fail('無權管理此班級',403);return c;}
async function teacherStudent(u,cid,sid){await teacherClass(u,cid);const m=await one('edu_members',{class_id:eq(cid),student_id:eq(sid),approved:'eq.true'});if(!m)fail('找不到學生',404);return m;}
async function studentView(sid){const ms=await get('edu_members',{student_id:eq(sid)});const cs=ms.length?await get('edu_classes',{id:ids(ms.map(m=>m.class_id)),select:'id,name'}):[];const allowed=ms.filter(m=>m.approved).map(m=>m.class_id);const aa=allowed.length?await get('edu_assignments',{class_id:ids(allowed),order:'created_at.desc'}):[];const ss=await get('edu_submissions',{student_id:eq(sid)});return {classes:ms.map(m=>({...m,name:cs.find(c=>c.id===m.class_id)?.name})),assignments:aa.map(a=>details(a,ss.find(s=>s.assignment_id===a.id)))};}
module.exports=async(req,res)=>{res.setHeader('Cache-Control','no-store');try{if(req.method!=='POST')fail('Method not allowed',405);if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)fail('不允許跨站請求',403);if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)fail('尚未設定 Vercel 環境變數',503);const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};const a=b.action;const raw=(req.headers.cookie||'').match(/(?:^|; )edu_session=([a-f0-9]{64})(?:;|$)/)?.[1];let u;
if(['login','register'].includes(a)){const login=clean(b.login,100).toLowerCase();const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||'unknown').split(',')[0];const bucket=Math.floor(Date.now()/900000);if(!await rpc('edu_rate',{p_key:hash('ip:'+ip),p_bucket:bucket,p_max:60})||!await rpc('edu_rate',{p_key:hash('login:'+login),p_bucket:bucket,p_max:10}))fail('嘗試次數過多，請稍後再試',429);if(a==='login'){u=await one('edu_users',{login:eq(login)});if(!u||!verify(b.password,u.password_hash))fail('帳號或密碼錯誤',401);return res.json(await session(req,res,u));}const role=b.role;if(!['teacher','parent','student'].includes(role))fail('身分錯誤');if(role==='teacher'&&(!process.env.TEACHER_SETUP_CODE||b.setup!==process.env.TEACHER_SETUP_CODE))fail('教師開通碼錯誤',403);const pass=clean(b.password,128);if(role==='student'?!/^\d{6}$/.test(pass):pass.length<10)fail(role==='student'?'請設定六位數密碼':'密碼至少 10 字元');if(!/^[a-z0-9@._+-]{3,100}$/.test(login))fail('帳號格式錯誤');const [newUser]=await add('edu_users',{login,name:clean(b.name,60),role,password_hash:passwordHash(pass)});return res.json(await session(req,res,newUser));}
if(!raw)fail('請先登入',401);const s=await one('edu_sessions',{token:eq(hash(raw)),expires:'gt.'+new Date().toISOString()});if(!s)fail('請重新登入',401);u=await one('edu_users',{id:eq(s.user_id)});if(!u)fail('請重新登入',401);
if(a==='logout'){await del('edu_sessions',{token:eq(hash(raw))});res.setHeader('Set-Cookie','edu_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0');return res.json({ok:true});}
if(a==='me')return res.json(publicUser(u));
let out;
if(u.role==='teacher'){
 if(a==='dashboard'){const classes=await get('edu_classes',{teacher_id:eq(u.id)});out={classes};}
 else if(a==='createClass')out=(await add('edu_classes',{teacher_id:u.id,name:clean(b.name,60),code:code('C')}))[0];
 else if(a==='classDetail'){const c=await teacherClass(u,b.classId);const m=await get('edu_members',{class_id:eq(c.id),order:'seat.asc'});const users=m.length?await get('edu_users',{id:ids(m.map(x=>x.student_id)),select:'id,name,login'}):[];const aa=await get('edu_assignments',{class_id:eq(c.id),order:'created_at.desc'});const ss=aa.length?await get('edu_submissions',{assignment_id:ids(aa.map(x=>x.id))}):[];out={class:c,members:m.map(x=>({...x,user:users.find(y=>y.id===x.student_id)})),assignments:aa,submissions:ss};}
 else if(a==='addStudent'){const c=await teacherClass(u,b.classId);const login=code('S').toLowerCase(),password=pin();const id=await rpc('edu_add_student',{p_teacher:u.id,p_class:c.id,p_login:login,p_name:clean(b.name,60),p_hash:passwordHash(password),p_seat:clean(b.seat,20)});out={id,login,password};}
 else if(a==='approve'){await teacherClass(u,b.classId);out=await patch('edu_members',{class_id:eq(b.classId),student_id:eq(b.studentId)},{approved:true});}
 else if(a==='reject'){await teacherClass(u,b.classId);out=await del('edu_members',{class_id:eq(b.classId),student_id:eq(b.studentId),approved:'eq.false'});}
 else if(a==='reset'){await teacherStudent(u,b.classId,b.studentId);const password=pin();await patch('edu_users',{id:eq(b.studentId),role:'eq.student'},{password_hash:passwordHash(password)});await del('edu_sessions',{user_id:eq(b.studentId)});out={password};}
 else if(a==='invite'){await teacherStudent(u,b.classId,b.studentId);const c=code('P');await add('edu_invites',{code:hash(c),student_id:b.studentId,expires:new Date(Date.now()+864e5).toISOString()});out={code:c};}
 else if(a==='publish'){if(!Array.isArray(b.classIds)||!b.classIds.length||b.classIds.length>30)fail('請選擇班級');const classes=[...new Set(b.classIds)];for(const id of classes)await teacherClass(u,id);if(!Array.isArray(b.questions)||!b.questions.length||b.questions.length>50)fail('題目須為 1–50 題');const questions=b.questions.map(q=>{if(!Array.isArray(q.options)||q.options.length<2||q.options.length>4||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length)fail('題目選項設定錯誤');return {text:clean(q.text,500),options:q.options.map(x=>clean(x,300)),correct:q.correct,explanation:clean(q.explanation,1000)};});const due=new Date(b.due);if(!Number.isFinite(+due)||due<=new Date())fail('截止日期須在未來');out=await add('edu_assignments',classes.map(class_id=>({class_id,title:clean(b.title,100),due:due.toISOString(),questions})));}
 else fail('不支援此操作',403);
}else if(u.role==='student'){
 if(a==='dashboard')out=await studentView(u.id);
 else if(a==='join'){const c=await one('edu_classes',{code:eq(clean(b.code,20).toUpperCase())});if(!c)fail('找不到班級');out=await add('edu_members',{class_id:c.id,student_id:u.id,seat:clean(b.seat,20),approved:false});}
 else if(a==='submit'){const as=await one('edu_assignments',{id:eq(b.assignmentId)});if(!as)fail('找不到作業',404);if(!await one('edu_members',{class_id:eq(as.class_id),student_id:eq(u.id),approved:'eq.true'}))fail('無權作答',403);const old=await one('edu_submissions',{assignment_id:eq(as.id),student_id:eq(u.id)});if(old){out=details(as,old);}else{if(new Date(as.due)<new Date())fail('作業已截止');if(!Array.isArray(b.answers)||b.answers.length!==as.questions.length||b.answers.some((v,i)=>!Number.isInteger(v)||v<0||v>=as.questions[i].options.length))fail('請完成所有題目');const score=Math.round(100*b.answers.filter((v,i)=>v===as.questions[i].correct).length/as.questions.length);const [sub]=await add('edu_submissions',{assignment_id:as.id,student_id:u.id,answers:b.answers,score});out=details(as,sub);}}
 else fail('不支援此操作',403);
}else if(u.role==='parent'){
 if(a==='bind'){const c=clean(b.code,20).toUpperCase();out=await rpc('edu_bind',{p_code:hash(c),p_parent:u.id});}
 else if(a==='dashboard'){const links=await get('edu_parent_links',{parent_id:eq(u.id)});out={children:await Promise.all(links.map(async l=>{const child=await one('edu_users',{id:eq(l.student_id),select:'id,name'});return {...child,...await studentView(l.student_id)};}))};}
 else fail('不支援此操作',403);
}else fail('無權限',403);return res.json(out);
}catch(e){if(!e.status)console.error(e.name,e.message);return res.status(e.status||500).json({error:e.status?e.message:'系統暫時無法處理，請稍後再試'});}};

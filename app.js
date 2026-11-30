(() => {
  const cfg = window.PROJECT_CONFIG || {};
  const configured = window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.startsWith("YOUR_") && !cfg.SUPABASE_ANON_KEY.startsWith("YOUR_");
  const client = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const bucket = cfg.STORAGE_BUCKET || "project-media";
  let isAdmin = false;
  const $ = id => document.getElementById(id);
  const toast = msg => { const t=$("toast"); t.textContent=msg; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),2800); };
  const safeName = name => name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"-").slice(-90);
  const setNotice = () => { $("setupNotice").classList.toggle("hidden", !!client); };
  const refreshAdmin = () => {
    $("videoAdmin").classList.toggle("hidden", !isAdmin || !client);
    $("imageUpload").parentElement.classList.toggle("hidden", !isAdmin || !client);
    $("loginButton").classList.toggle("hidden", isAdmin || !client);
    $("logoutButton").classList.toggle("hidden", !isAdmin);
    $("authStatus").textContent = isAdmin ? "Signed in as administrator" : "Public viewing · Admin upload access";
  };
  async function listFiles(prefix) {
    const {data,error}=await client.storage.from(bucket).list(prefix,{limit:100,sortBy:{column:"created_at",order:"desc"}});
    if(error) throw error; return data||[];
  }
  async function publicUrl(path) { return client.storage.from(bucket).getPublicUrl(path).data.publicUrl; }
  async function loadMedia() {
    if(!client) return;
    try {
      const files=await listFiles("images");
      const gallery=$("gallery"); gallery.innerHTML="";
      if(!files.length) gallery.innerHTML='<div class="empty-gallery">Your project photos will appear here once uploaded.</div>';
      for(const f of files.filter(x=>x.name && !x.name.startsWith("."))) {
        const path="images/"+f.name, url=await publicUrl(path), card=document.createElement("article");
        card.className="gallery-item"; const img=document.createElement("img"); img.src=url; img.alt="Project gallery image"; img.loading="lazy"; card.append(img);
        if(isAdmin){const del=document.createElement("button");del.className="button danger";del.textContent="Delete";del.onclick=()=>deletePath(path);card.append(del);}
        gallery.append(card);
      }
      const vids=await listFiles("video");
      const video=vids.find(x=>x.name && !x.name.startsWith("."));
      const area=$("videoContent"); area.innerHTML="";
      if(video){const el=document.createElement("video");el.controls=true;el.playsInline=true;el.src=await publicUrl("video/"+video.name);area.append(el);$("deleteVideo").classList.toggle("hidden",!isAdmin);}
      else {area.className="video-placeholder";area.innerHTML='<div class="play-icon">▶</div><p>No project video has been uploaded yet.</p>';}
    } catch(e) { console.error(e); toast("Could not load media. Check storage setup."); }
  }
  async function deletePath(path) {
    if(!isAdmin || !confirm("Delete this project media file?")) return;
    const {error}=await client.storage.from(bucket).remove([path]);
    if(error) toast(error.message); else {toast("Media deleted.");loadMedia();}
  }
  async function upload(file, folder, replace=false) {
    if(!client || !isAdmin) return toast("Administrator sign-in is required.");
    if(!file) return;
    if(folder==="video" && !file.type.startsWith("video/")) return toast("Please choose a video file.");
    if(folder==="images" && !file.type.startsWith("image/")) return toast("Please choose an image file.");
    if(folder==="video" && replace) {
      const old=await listFiles("video");
      if(old.length) {const {error}=await client.storage.from(bucket).remove(old.filter(x=>x.name).map(x=>"video/"+x.name));if(error) return toast(error.message);}
    }
    const path=folder+"/"+Date.now()+"-"+safeName(file.name);
    const {error}=await client.storage.from(bucket).upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(error) toast(error.message); else {toast("Upload complete.");await loadMedia();}
  }
  $("view").addEventListener("input",e=>{const v=Number(e.target.value);$("viewValue").textContent=v+"°";$("model").style.transform=`perspective(900px) rotateY(${v}deg)`;});
  $("scale").addEventListener("input",e=>{const v=Number(e.target.value);$("scaleValue").textContent=v+"%";$("model").style.transform+=` scale(${v/100})`;});
  $("resetView").onclick=()=>{$("view").value=0;$("scale").value=100;$("view").dispatchEvent(new Event("input"));$("scaleValue").textContent="100%";$("model").style.transform="perspective(900px) rotateY(0deg) scale(1)";};
  $("imageUpload").onchange=e=>{for(const f of e.target.files) upload(f,"images");e.target.value="";};
  $("videoUpload").onchange=e=>{upload(e.target.files[0],"video",true);e.target.value="";};
  $("deleteVideo").onclick=async()=>{if(!isAdmin||!confirm("Delete the shared project video?"))return;const files=await listFiles("video");const {error}=await client.storage.from(bucket).remove(files.filter(x=>x.name).map(x=>"video/"+x.name));if(error)toast(error.message);else{toast("Video deleted.");loadMedia();}};
  $("loginButton").onclick=()=>$("loginDialog").showModal();
  $("loginForm").onsubmit=async e=>{e.preventDefault();if(!client)return;const {data,error}=await client.auth.signInWithPassword({email:$("email").value,password:$("password").value});if(error){$("loginMessage").textContent=error.message;return;}isAdmin=!!data.session;$("loginDialog").close();refreshAdmin();loadMedia();toast("Signed in.");};
  $("logoutButton").onclick=async()=>{await client.auth.signOut();isAdmin=false;refreshAdmin();loadMedia();toast("Signed out.");};
  $("loginDialog").querySelector(".dialog-close").onclick=()=>$("loginDialog").close();
  const menu=$(".menu-toggle");menu.onclick=()=>{const nav=$("nav");nav.classList.toggle("open");menu.setAttribute("aria-expanded",nav.classList.contains("open"));};
  $("nav").querySelectorAll("a").forEach(a=>a.onclick=()=>$("nav").classList.remove("open"));
  setNotice();refreshAdmin();
  if(client){client.auth.getSession().then(({data})=>{isAdmin=!!data.session;refreshAdmin();loadMedia();});client.auth.onAuthStateChange((_event,session)=>{isAdmin=!!session;refreshAdmin();loadMedia();});}
})();
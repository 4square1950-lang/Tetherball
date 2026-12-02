(() => {
  const make = (tag,text) => {const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
  const button = (label,click) => {const node=make('button',label);node.type='button';node.addEventListener('click',click);return node;};
  function create(key,names,selfName,{inboxOnly=false}={}) {
    let state={following:[],threads:{}};
    try {const saved=JSON.parse(localStorage.getItem(key+'-profile-social-v1'));if(saved)state=saved;} catch {}
    const save=()=>localStorage.setItem(key+'-profile-social-v1',JSON.stringify(state));
    const people=names.map((name,id)=>({name,id:String(id),handle:name.toLowerCase().replace(/[^a-z0-9]+/g,'_'),follows:id%3===0}));
    const host=make('section');host.className='profile-social sport-panel';
    const counts=make('div');counts.className='sport-connections';
    const search=make('input');search.type='search';search.placeholder='Name or username';search.setAttribute('aria-label','Search test profiles');
    const list=make('div');list.className='profile-social-list';
    const query=make('div');query.className='profile-social-search';query.append(search,button('Search',render),button('Messages',()=>openDialog('Messages',showThreads)));
    const modal=make('dialog');modal.className='sport-editor profile-social-dialog';
    let filter='';
    function openDialog(title,draw){
      const heading=make('header');heading.append(make('h2',title),button('Close',()=>modal.close()));
      const body=make('div');modal.replaceChildren(heading,body);draw(body);
      if(!modal.open)modal.showModal();
    }
    function render(){
      const following=new Set(state.following);
      counts.replaceChildren();
      for(const [type,label,predicate] of [['friends','Friends',p=>p.follows&&following.has(p.id)],['followers','Followers',p=>p.follows],['following','Following',p=>following.has(p.id)]]){
        const matches=people.filter(predicate);
        const toggle=button(matches.length+' '+label,()=>{filter=filter===type?'':type;render();counts.querySelector('[data-connection="'+type+'"]').focus();});
        toggle.dataset.connection=type;
        toggle.setAttribute('aria-expanded',String(filter===type));counts.append(toggle);
      }
      const term=search.value.trim().toLowerCase();
      const matches=people.filter(p=>(!filter||(filter==='friends'?p.follows&&following.has(p.id):filter==='followers'?p.follows:following.has(p.id)))&&(!term||(p.name+' @'+p.handle).toLowerCase().includes(term)));
      list.hidden=!filter&&!term;list.replaceChildren();
      if(!list.hidden&&!matches.length)list.append(make('p','No profiles found.'));
      for(const p of matches){
        const row=make('div');
        row.append(button(p.name,()=>openPerson(p)),make('small','@'+p.handle));list.append(row);
      }
    }
    function openPerson(p){
      openDialog(p.name,body=>{
        body.append(make('p','@'+p.handle+' · Test profile'),button(state.following.includes(p.id)?'Unfollow':'Follow',()=>{
          state.following=state.following.includes(p.id)?state.following.filter(id=>id!==p.id):[...state.following,p.id];
          save();render();openPerson(p);
        }),button('Send message',()=>openThread(p)));
      });
    }
    function showThreads(body){
      body.append(button(selfName+' (you)',()=>openThread({name:selfName,id:'self'})));
      for(const p of people.filter(p=>inboxOnly||state.threads[p.id]?.length))body.append(button(p.name,()=>openThread(p)));
    }
    function openThread(p){
      const thread=state.threads[p.id]??[];
      openDialog(p.name,body=>{
        body.append(button('Back to messages',()=>openDialog('Messages',showThreads)));
        const log=make('div');log.setAttribute('role','log');
        for(const line of thread)log.append(make('p',(line.mine?'You':p.name)+' · '+line.text));
        const form=make('form'),input=make('input'),status=make('small'),send=make('button','Send');
        input.required=true;input.maxLength=500;input.setAttribute('aria-label','Message');status.setAttribute('role','status');
        form.append(input,send,status);
        form.addEventListener('submit',event=>{
          event.preventDefault();const text=input.value.trim();if(!text)return;
          const pending=thread.slice(thread.findLastIndex(line=>!line.mine)+1).length;
          if(p.id!=='self'&&pending>=2){status.textContent='Wait for a reply before sending another message.';return;}
          thread.push({mine:true,text});
          if(p.id!=='self'&&p.follows)thread.push({mine:false,text:'Thanks for the note! See you at the venue.'});
          state.threads[p.id]=thread;save();openThread(p);
        });
        body.append(log,form);
      });
    }
    search.addEventListener('input',render);
    search.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();render();}});
    if(inboxOnly)host.append(button("Messages",()=>openDialog("Messages",showThreads)),modal);else host.append(counts,query,list,modal);render();return host;
  }
  globalThis.SportProfileSocial={create};
})();

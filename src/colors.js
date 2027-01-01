/* ============================================================
   10e. Farben & Looks — lokale Farbsets, Favoriten und präzise Eingabe
   ============================================================ */
const COLOR_SETS = [
  {name:'Standard',bg:'#dbe4ec',box:'#f0f5f9'},
  {name:'Salbei',bg:'#e7eee5',box:'#f5f8f2'},
  {name:'Sand',bg:'#f0e7d8',box:'#fffaf0'},
  {name:'Eisblau',bg:'#e3edf5',box:'#f4f9fd'},
  {name:'Flieder',bg:'#eee6f4',box:'#faf5ff'},
  {name:'Rosé',bg:'#f4e5e5',box:'#fff7f5'}
];
const K_COLORS = 'trainingsplan.v1.colors';
var colorLibrary = store.read(K_COLORS, {});
if(!colorLibrary || typeof colorLibrary !== 'object') colorLibrary={};
colorLibrary.favorites = (Array.isArray(colorLibrary.favorites) ? colorLibrary.favorites : [])
  .filter(function(p){return p && normalizeHex(p.bg) && normalizeHex(p.box);})
  .slice(0,8).map(function(p){return {bg:normalizeHex(p.bg),box:normalizeHex(p.box)};});
colorLibrary.recent = (Array.isArray(colorLibrary.recent) ? colorLibrary.recent : [])
  .map(normalizeHex).filter(Boolean).filter(function(c,i,a){return a.indexOf(c)===i;}).slice(0,12);
var colorMode='looks', colorTarget='bg';

function normalizeHex(value){
  var match=String(value).trim().match(/^#?([a-f\d]{3}|[a-f\d]{6})$/i);
  if(!match) return null;
  var hex=match[1].toLowerCase();
  if(hex.length===3) hex=hex.split('').map(function(c){return c+c;}).join('');
  return '#'+hex;
}
function hexToHsl(hex){
  var rgb=[1,3,5].map(function(i){return parseInt(hex.slice(i,i+2),16)/255;});
  var max=Math.max.apply(null,rgb),min=Math.min.apply(null,rgb),d=max-min,l=(max+min)/2,s=0,hue=0;
  if(d){
    s=d/(1-Math.abs(2*l-1));
    if(max===rgb[0]) hue=((rgb[1]-rgb[2])/d)%6;
    else if(max===rgb[1]) hue=(rgb[2]-rgb[0])/d+2;
    else hue=(rgb[0]-rgb[1])/d+4;
    hue=(hue*60+360)%360;
  }
  return {h:Math.round(hue),s:Math.round(s*100),l:Math.round(l*100)};
}
function hslToHex(hsl){
  var hue=((hsl.h%360)+360)%360,s=hsl.s/100,l=hsl.l/100;
  var c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((hue/60)%2-1)),m=l-c/2;
  var rgb=hue<60?[c,x,0]:hue<120?[x,c,0]:hue<180?[0,c,x]:hue<240?[0,x,c]:hue<300?[x,0,c]:[c,0,x];
  return '#'+rgb.map(function(v){return Math.round((v+m)*255).toString(16).padStart(2,'0');}).join('');
}
function currentLook(){return {bg:normalizeHex(theme.bg || COLOR_DEFAULT.bg),box:normalizeHex(theme.box || COLOR_DEFAULT.box)};}
function sameLook(a,b){return a.bg===b.bg && a.box===b.box;}
function rememberColors(colors){
  colors.forEach(function(hex){colorLibrary.recent=[hex].concat(colorLibrary.recent.filter(function(c){return c!==hex;})).slice(0,12);});
  store.write(K_COLORS,colorLibrary);
}
function useLook(look,focusId,changedKey){
  theme=Object.assign({},theme,{bg:ensureLight(look.bg,0.75),box:ensureLight(look.box,0.75)});
  saveTheme();applyTheme();rememberColors(changedKey ? [theme[changedKey]] : [theme.box,theme.bg]);renderColorDialog(focusId);
}
/** Vorschau in denselben Tönen, in denen das Training erscheint. */
function lookStyle(node,look){
  node.style.setProperty('--look-bg','linear-gradient(145deg,'+deepTone(look.bg,.07)+','+deepTone(look.bg,.018)+')');
  node.style.setProperty('--look-box',deepTone(look.box,.1));
}

function renderColorDialog(focusId){
  var body=document.getElementById('color-dlg-body');
  body.replaceChildren();
  var current=currentLook();
  var modes=h('div',{class:'color-switch','aria-label':'Art der Farbauswahl'});
  [{id:'looks',name:'Farbsets'},{id:'custom',name:'Einzelfarbe'}].forEach(function(mode){
    var b=h('button',{type:'button',id:'color-mode-'+mode.id,text:mode.name,'aria-pressed':String(colorMode===mode.id)});
    b.addEventListener('click',function(){colorMode=mode.id;renderColorDialog(b.id);});modes.appendChild(b);
  });
  body.appendChild(modes);

  var preview=h('div',{class:'look-preview',id:'color-look-preview'});lookStyle(preview,current);
  preview.appendChild(h('div',{class:'look-preview-card',text:'Aktueller Look · Übungsboxen'}));
  var values=h('div',{class:'look-values'});
  values.appendChild(h('span',{text:'Hintergrund '+current.bg.toUpperCase()}));
  values.appendChild(h('span',{text:'Boxen '+current.box.toUpperCase()}));preview.appendChild(values);body.appendChild(preview);
  var saved=colorLibrary.favorites.some(function(p){return sameLook(p,current);});
  var favorite=h('button',{type:'button',class:'color-favorite',id:'color-save-look',text:saved?'★ Favorit entfernen':'☆ Diesen Look merken','aria-pressed':String(saved)});
  favorite.addEventListener('click',function(){
    if(saved) colorLibrary.favorites=colorLibrary.favorites.filter(function(p){return !sameLook(p,current);});
    else {
      if(colorLibrary.favorites.length>=8){toast('Bis zu 8 Lieblingslooks. Entferne zuerst einen Favoriten.');return;}
      colorLibrary.favorites.push(current);
    }
    store.write(K_COLORS,colorLibrary);renderColorDialog(favorite.id);
  });body.appendChild(favorite);

  function section(title){var s=h('section',{class:'color-section'});s.appendChild(h('h3',{text:title}));body.appendChild(s);return s;}
  function lookButtons(parent,looks,prefix){
    var grid=h('div',{class:'look-grid'});
    looks.forEach(function(look,i){
      var name=look.name || 'Mein Look '+(i+1);
      var button=h('button',{type:'button',class:'look-button',id:prefix+i,'aria-pressed':String(sameLook(current,look)),
        'aria-label':name+', Hintergrund '+look.bg+', Boxen '+look.box,title:'Hintergrund '+look.bg+' · Boxen '+look.box});
      lookStyle(button,look);
      button.appendChild(h('span',{class:'look-mini','aria-hidden':'true'},[h('span')]));
      button.appendChild(h('span',{class:'look-name',text:name}));
      button.addEventListener('click',function(){useLook(look,button.id);});grid.appendChild(button);
    });parent.appendChild(grid);
  }
  if(colorMode==='looks'){
    lookButtons(section('Abgestimmte Farbsets'),COLOR_SETS,'color-set-');
    var favorites=section('Lieblingslooks');
    if(colorLibrary.favorites.length) lookButtons(favorites,colorLibrary.favorites,'color-favorite-');
    else favorites.appendChild(h('p',{class:'dlg-note',text:'Speichere oben einen Look aus Hintergrund und Boxen. Danach reicht ein Klick zum Wiederverwenden.'}));
  } else {
    var editor=section('Eigene Farbe');
    var targets=h('div',{class:'color-switch','aria-label':'Farbe ändern für'});
    [{key:'bg',name:'Hintergrund'},{key:'box',name:'Übungsboxen'}].forEach(function(target){
      var button=h('button',{type:'button',id:'color-target-'+target.key,text:target.name,'aria-pressed':String(colorTarget===target.key)});
      button.addEventListener('click',function(){colorTarget=target.key;renderColorDialog(button.id);});targets.appendChild(button);
    });editor.appendChild(targets);
    var candidate=current[colorTarget],hsl=hexToHsl(candidate),valid=true,controls=[];
    var hexRow=h('div',{class:'color-hex-row'});
    var swatch=h('div',{class:'color-candidate','aria-hidden':'true'});hexRow.appendChild(swatch);
    var field=h('div',{class:'color-hex-field'});
    field.appendChild(h('label',{for:'color-hex',text:'Hex-Farbwert'}));
    var hex=h('input',{type:'text',id:'color-hex',value:candidate.toUpperCase(),maxlength:'7',spellcheck:'false',autocomplete:'off','aria-describedby':'color-feedback','aria-invalid':'false'});
    field.appendChild(hex);hexRow.appendChild(field);editor.appendChild(hexRow);
    var feedback=h('p',{id:'color-feedback',class:'color-feedback',role:'status'});
    var draftPreview=h('div',{class:'look-preview',id:'color-draft-preview','aria-label':'Vorschau nach Übernahme'},[
      h('div',{class:'look-preview-card',text:'Vorschau · Übungsboxen'})
    ]);
    var apply=h('button',{type:'button',class:'btn-line primary',id:'color-apply',text:'Farbe übernehmen'});
    function update(syncHex){
      var safe=ensureLight(candidate,0.75);
      swatch.style.backgroundColor=candidate;
      var draft=currentLook();draft[colorTarget]=safe;lookStyle(draftPreview,draft);
      controls.forEach(function(ctrl){ctrl.range.value=hsl[ctrl.key];ctrl.number.value=hsl[ctrl.key];ctrl.number.setAttribute('aria-invalid','false');});
      if(syncHex) hex.value=candidate.toUpperCase();
      hex.setAttribute('aria-invalid',String(!valid));apply.disabled=!valid;
      if(!valid) feedback.textContent='Bitte einen gültigen Hex-Wert eingeben, z. B. #E7EEE5 oder #ABC.';
      else feedback.textContent=safe===candidate?'Diese Farbe wird exakt als '+candidate.toUpperCase()+' übernommen.':'Die App hat dunklen Text. Gewählt: '+candidate.toUpperCase()+'. Als helle Variante wird '+safe.toUpperCase()+' übernommen.';
      apply.textContent=safe===candidate?'Farbe übernehmen':'Aufgehellte Farbe übernehmen';
      controls[0].range.style.background='linear-gradient(to right,#ff0000,#ffff00,#00ff00,#00ffff,#0000ff,#ff00ff,#ff0000)';
      controls[1].range.style.background='linear-gradient(to right,hsl('+hsl.h+' 0% '+hsl.l+'%),hsl('+hsl.h+' 100% '+hsl.l+'%))';
      controls[2].range.style.background='linear-gradient(to right,#000,hsl('+hsl.h+' '+hsl.s+'% 50%),#fff)';
    }
    [{key:'h',label:'Farbton (°)',max:360},{key:'s',label:'Sättigung (%)',max:100},{key:'l',label:'Helligkeit (%)',max:100}].forEach(function(channel){
      var row=h('div',{class:'color-control'}),id='color-'+channel.key;
      row.appendChild(h('label',{for:id,text:channel.label}));
      var range=h('input',{type:'range',id:id,min:'0',max:String(channel.max),step:'1','aria-label':channel.label});
      var number=h('input',{type:'number',id:id+'-number',min:'0',max:String(channel.max),step:'1',inputmode:'numeric','aria-label':channel.label+' genauer Wert'});
      function change(input){
        var value=Number(input.value);
        if(input.value==='' || !Number.isInteger(value) || value<0 || value>channel.max){number.setAttribute('aria-invalid','true');apply.disabled=true;feedback.textContent='Bitte '+channel.label+' zwischen 0 und '+channel.max+' eingeben.';return;}
        hsl[channel.key]=value;candidate=hslToHex(hsl);valid=true;update(true);
      }
      range.addEventListener('input',function(){change(range);});number.addEventListener('input',function(){change(number);});
      row.appendChild(range);row.appendChild(number);editor.appendChild(row);controls.push({key:channel.key,range:range,number:number});
    });
    hex.addEventListener('input',function(){var parsed=normalizeHex(hex.value);valid=!!parsed;if(valid){candidate=parsed;hsl=hexToHsl(candidate);}update(false);});
    hex.addEventListener('blur',function(){if(valid) hex.value=candidate.toUpperCase();});
    hex.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();if(!apply.disabled) apply.click();}});
    apply.addEventListener('click',function(){if(apply.disabled)return;var look=currentLook();look[colorTarget]=ensureLight(candidate,0.75);useLook(look,apply.id,colorTarget);});
    editor.appendChild(feedback);editor.appendChild(draftPreview);editor.appendChild(apply);update(false);

    var history=section('Zuletzt verwendete Farben');
    if(colorLibrary.recent.length){
      var chips=h('div',{class:'color-history'});
      colorLibrary.recent.forEach(function(color,i){
        var button=h('button',{type:'button',class:'color-chip',id:'color-recent-'+i,title:color.toUpperCase(),
          'aria-label':color.toUpperCase()+' für '+(colorTarget==='bg'?'Hintergrund':'Übungsboxen')+' verwenden','aria-pressed':String(current[colorTarget]===color)});
        button.style.backgroundColor=color;
        button.addEventListener('click',function(){var look=currentLook();look[colorTarget]=color;useLook(look,'color-target-'+colorTarget,colorTarget);});chips.appendChild(button);
      });history.appendChild(chips);
    } else history.appendChild(h('p',{class:'dlg-note',text:'Übernommene Farben erscheinen hier und lassen sich mit einem Klick erneut verwenden.'}));
  }
  if(focusId){var focus=document.getElementById(focusId);if(focus)focus.focus({preventScroll:true});}
}
function wireColorUi(){
  var dlg=document.getElementById('color-dialog');
  document.getElementById('color-btn').addEventListener('click',function(){
    renderColorDialog();
    if(typeof dlg.showModal==='function')dlg.showModal();else dlg.setAttribute('open','');
  });
  document.getElementById('color-close').addEventListener('click',function(){
    if(typeof dlg.close==='function')dlg.close();else dlg.removeAttribute('open');
  });
  document.getElementById('color-reset').addEventListener('click',function(){
    theme={};saveTheme();applyTheme();renderColorDialog('color-reset');
  });
}

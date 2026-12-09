(function(){var k='mt_theme',t;try{t=localStorage.getItem(k)}catch(e){}if(!t)t='light';document.documentElement.dataset.theme=t;
window.mtToggle=function(){var n=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=n;try{localStorage.setItem(k,n)}catch(e){}mtLabel()};
window.mtLabel=function(){var b=document.querySelectorAll('[data-tt]');var d=document.documentElement.dataset.theme==='dark';b.forEach(function(x){x.innerHTML=d?'☀️ Light':'🌙 Dark'})};
document.addEventListener('DOMContentLoaded',mtLabel)})();

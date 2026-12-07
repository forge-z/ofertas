(function(){
  var cards=[].slice.call(document.querySelectorAll('.card')), busca=document.getElementById('busca');
  var nicho='';
  function aplica(){
    var q=(busca&&busca.value||'').toLowerCase().trim();
    cards.forEach(function(c){
      var okN=!nicho||(c.dataset.nichos||'').split(',').indexOf(nicho)>=0;
      var okQ=!q||(c.dataset.titulo||'').indexOf(q)>=0;
      c.style.display=(okN&&okQ)?'':'none';
    });
  }
  if(busca) busca.addEventListener('input',aplica);
})();

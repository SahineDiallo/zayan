const payOnlineBtn = document.getElementById("payOnlineBtn");
const codBtn = document.getElementById("codBtn");

// =====================
// PAIEMENT EN LIGNE PAYDUNYA
// =====================
payOnlineBtn.addEventListener("click", () => {

  payOnlineBtn.disabled = true;
  payOnlineBtn.innerText = "Redirection vers PayDunya...";

  fetch(`/payments/paydunya/${ORDER_ID}/`, {
    method: "POST",
    headers: {
      "X-CSRFToken": csrftoken
    }
  })
  .then(res => res.json())
  .then(data => {
    if(data.success){
      window.location.href = data.payment_url;
    } else {
      alert("Erreur paiement PayDunya");
      resetOnlineBtn();
    }
  })
  .catch(() => {
    alert("Erreur réseau PayDunya");
    resetOnlineBtn();
  });

});

function resetOnlineBtn(){
  payOnlineBtn.innerText = "💳 Payer en ligne";
  payOnlineBtn.disabled = false;
}

// =====================
// PAIEMENT À LA LIVRAISON
// =====================
codBtn.addEventListener("click", () => {

  codBtn.disabled = true;
  codBtn.innerText = "Confirmation en cours...";

  fetch(`/orders/confirm-cod/${ORDER_ID}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrftoken
    }
  })
  .then(res => res.json())
  .then(data => {

    if(data.success){
      window.location.href = `/orders/confirmation/${ORDER_ID}/`;
    } else {
      alert(data.error || "Erreur lors de la confirmation.");
      resetCodBtn();
    }

  })
  .catch(()=>{
    alert("Erreur réseau");
    resetCodBtn();
  });

});

function resetCodBtn(){
  codBtn.innerText = "🚚 Paiement à la livraison";
  codBtn.disabled = false;
}

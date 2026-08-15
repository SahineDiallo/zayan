function updateCartBadge(){
  fetch("/cart/api/count/")
    .then(res => res.json())
    .then(data => {
      document.getElementById("cartCount").innerText = data.count;
      document.getElementById("mobileCartCount").innerText = data.count;
    });
}

updateCartBadge();

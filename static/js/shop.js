const grid = document.getElementById("productGrid");
const emptyBox = document.getElementById("emptyShop");
const filterBar = document.getElementById("filterBar");
const paginationBox = document.getElementById("pagination");

let allProducts = [];
let categories = [];

let currentPage = 1;
const perPage = 12;

/* ================= FETCH ================= */

fetch("/api/products/")
  .then(res => res.json())
  .then(data => {
    allProducts = data;
    extractCategories();
    renderFilters();
    renderPaginatedProducts();
  })
  .catch(() => {
    emptyBox.classList.remove("hidden");
    emptyBox.innerText = "Erreur chargement produits.";
  });

/* ================= CATEGORIES ================= */

function extractCategories(){
  const map = {};
  allProducts.forEach(p=>{
    if(p.category && p.category_name){
      map[p.category] = p.category_name;
    }
  });

  categories = Object.entries(map).map(([id,name])=>{
    return {id,name};
  });
}

/* ================= FILTER UI ================= */

function renderFilters(){
  filterBar.innerHTML = `
    <button onclick="filterCategory('all',this)"
            class="filter-btn active">
      Tous
    </button>
  `;

  categories.forEach(cat=>{
    filterBar.innerHTML += `
      <button onclick="filterCategory(${cat.id},this)"
              class="filter-btn">
        ${cat.name}
      </button>
    `;
  });
}

/* ================= PAGINATION ================= */

function renderPaginatedProducts(products = allProducts){

  const start = (currentPage - 1) * perPage;
  const end = start + perPage;

  const pageProducts = products.slice(start, end);

  renderProducts(pageProducts);
  renderPagination(products.length);
}

function renderPagination(total){

  paginationBox.innerHTML = "";

  const totalPages = Math.ceil(total / perPage);
  if(totalPages <= 1) return;

  // Précédent
  paginationBox.innerHTML += `
    <button onclick="prevPage()"
      class="px-3 py-2 rounded-full border text-sm
      ${currentPage===1 ? "opacity-40 pointer-events-none" : "bg-white"}">
      ←
    </button>
  `;

  for(let i=1;i<=totalPages;i++){
    paginationBox.innerHTML += `
      <button onclick="goToPage(${i})"
        class="px-4 py-2 rounded-full border text-sm
        ${i===currentPage ? "bg-black text-white" : "bg-white"}">
        ${i}
      </button>
    `;
  }

  // Suivant
  paginationBox.innerHTML += `
    <button onclick="nextPage(${totalPages})"
      class="px-3 py-2 rounded-full border text-sm
      ${currentPage===totalPages ? "opacity-40 pointer-events-none" : "bg-white"}">
      →
    </button>
  `;
}


function prevPage(){
  if(currentPage > 1){
    currentPage--;
    renderPaginatedProducts(filteredProducts.length ? filteredProducts : allProducts);
    window.scrollTo({top:0, behavior:"smooth"});
  }
}

function nextPage(total){
  if(currentPage < total){
    currentPage++;
    renderPaginatedProducts(filteredProducts.length ? filteredProducts : allProducts);
    window.scrollTo({top:0, behavior:"smooth"});
  }
}


/* ================= PRODUCTS ================= */

let filteredProducts = [];

function renderProducts(products){
  grid.innerHTML = "";

  if(products.length === 0){
    emptyBox.classList.remove("hidden");
    return;
  }

  emptyBox.classList.add("hidden");

  products.forEach(p=>{
    grid.innerHTML += renderProduct(p);
  });
}

function renderProduct(product){

  let img = "/static/images/ui/no-image.jpg";
  if(product.variants && product.variants.length > 0 && product.variants[0].image){
    img = product.variants[0].image;
  }

  return `
  <a href="/product/${product.slug}/"
     class="bg-white rounded-xl shadow hover:shadow-md transition overflow-hidden group">

    <div class="overflow-hidden relative">
      <img src="${img}"
           class="w-full h-44 object-cover group-hover:scale-105 transition duration-300">
    </div>

    <div class="p-3">

      <h3 class="text-sm font-semibold leading-snug line-clamp-2">
        ${product.name}
      </h3>

      <p class="text-xs text-gray-500 mb-1">
        ${product.category_name || ""}
      </p>

      <p class="mt-1 text-black font-bold">
        ${product.min_price} FCFA
      </p>

    </div>

  </a>
  `;
}

/* ================= FILTER ================= */

function filterCategory(catId, btn){

  document.querySelectorAll(".filter-btn").forEach(b=>{
    b.classList.remove("active");
  });

  btn.classList.add("active");

  currentPage = 1;

  if(catId === "all"){
    filteredProducts = [];
    renderPaginatedProducts(allProducts);
    return;
  }

  filteredProducts = allProducts.filter(p => p.category == catId);
  renderPaginatedProducts(filteredProducts);
}

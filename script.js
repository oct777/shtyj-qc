const app = document.getElementById("app");
const homeButton = document.getElementById("homeButton");

const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightboxImage");
const lightboxTitle = document.getElementById("lightboxTitle");
const imageCounter = document.getElementById("imageCounter");

const closeLightboxButton = document.getElementById("closeLightbox");
const previousImageButton = document.getElementById("previousImage");
const nextImageButton = document.getElementById("nextImage");

let products = [];
let currentProduct = null;
let currentCategory = null;
let currentImages = [];
let currentImageIndex = 0;

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function encodePathPart(value) {
    return encodeURIComponent(value);
}

function formatNumber(number) {
    return String(number).padStart(2, "0");
}

function categoryLabel(category) {
    return category
        .split("-")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");
}

function buildProductCoverPath(product) {
    return [
        "qc",
        encodePathPart(product.folder),
        encodePathPart(product.cover || "cover.jpg")
    ].join("/");
}

function updateUrl(productName = null, category = null) {
    const url = new URL(window.location.href);

    if (productName) {
        url.searchParams.set("product", productName);
    } else {
        url.searchParams.delete("product");
    }

    if (category) {
        url.searchParams.set("category", category);
    } else {
        url.searchParams.delete("category");
    }

    window.history.pushState({}, "", url);
}

async function fetchJson(path) {
    const response = await fetch(path);

    if (!response.ok) {
        throw new Error(`Could not load ${path}`);
    }

    return response.json();
}

async function loadProducts() {
    try {
        const data = await fetchJson("products.json");

        if (!Array.isArray(data.products)) {
            throw new Error("products.json does not contain a products array");
        }

        products = data.products;
        openPageFromUrl();
    } catch (error) {
        console.error(error);

        app.innerHTML = `
            <section class="error-message">
                The archive could not load.
                Make sure Live Server is running and products.json is valid.
            </section>
        `;
    }
}

function openPageFromUrl() {
    const parameters = new URLSearchParams(window.location.search);

    const requestedProduct = parameters.get("product");
    const requestedCategory = parameters.get("category");

    if (!requestedProduct) {
        showHomepage(false);
        return;
    }

    const product = products.find((item) => item.name === requestedProduct);

    if (!product) {
        showHomepage(false);
        return;
    }

    if (
        requestedCategory &&
        product.categories.includes(requestedCategory)
    ) {
        showGallery(product, requestedCategory, false);
        return;
    }

    showProduct(product, false);
}

function showHomepage(pushHistory = true) {
    currentProduct = null;
    currentCategory = null;

    if (pushHistory) {
        updateUrl();
    }

    const productCards = products.map((product, index) => {
        const safeName = escapeHtml(product.name);
        const safeSeason = escapeHtml(product.season);
        const safeCover = buildProductCoverPath(product);

        return `
            <button
                class="product-card"
                data-product-index="${index}"
                aria-label="Open ${safeName}"
            >
                <div class="product-cover">
                    <img
                        src="${safeCover}"
                        alt="${safeName}"
                        onerror="this.style.display='none'"
                    >
                </div>

                <div class="product-information">
                    <span class="product-number">
                        ${formatNumber(index + 1)}
                    </span>

                    <div>
                        <span class="product-name">${safeName}</span>
                        <span class="product-season">${safeSeason}</span>
                    </div>

                    <span class="product-enter">
                        View archive
                        <span class="product-enter-arrow">→</span>
                    </span>
                </div>
            </button>
        `;
    }).join("");

    app.innerHTML = `
        <section class="archive-intro">
            <div>
                <p class="eyebrow">Digital QC Index</p>
                <h1 class="display-title">Product<br>Archive</h1>
            </div>

            <p class="intro-copy">
                A categorized visual record of production details,
                construction, finishes, tags, hardware and garment
                presentation.
            </p>
        </section>

        <p class="section-label">Available products</p>

        <section class="product-list">
            ${productCards}
        </section>
    `;

    document.querySelectorAll(".product-card").forEach((button) => {
        button.addEventListener("click", () => {
            const index = Number(button.dataset.productIndex);
            showProduct(products[index]);
        });
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadCategoryImages(product, category) {
    const basePath = [
        "qc",
        encodePathPart(product.folder),
        encodePathPart(category)
    ].join("/");

    try {
        const filenames = await fetchJson(`${basePath}/photos.json`);

        if (!Array.isArray(filenames)) {
            return [];
        }

        return filenames.map((filename) => {
            return `${basePath}/${encodePathPart(filename)}`;
        });
    } catch (error) {
        console.warn(error);
        return [];
    }
}

async function showProduct(product, pushHistory = true) {
    currentProduct = product;
    currentCategory = null;

    if (pushHistory) {
        updateUrl(product.name);
    }

    app.innerHTML = `
        <section class="loading-screen">
            <p>Loading categories</p>
        </section>
    `;

    const categoryData = await Promise.all(
        product.categories.map(async (category) => {
            const images = await loadCategoryImages(product, category);

            return {
                category,
                count: images.length
            };
        })
    );

    const categoryRows = categoryData.map((item, index) => {
        const safeCategory = escapeHtml(item.category);
        const displayName = escapeHtml(categoryLabel(item.category));

        return `
            <button
                class="category-row"
                data-category="${safeCategory}"
            >
                <span class="category-index">
                    ${formatNumber(index + 1)}
                </span>

                <span class="category-name">${displayName}</span>

                <span class="category-count">
                    ${item.count} ${item.count === 1 ? "image" : "images"}
                </span>

                <span class="category-arrow">→</span>
            </button>
        `;
    }).join("");

    const safeName = escapeHtml(product.name);
    const safeSeason = escapeHtml(product.season);
    const safeCover = buildProductCoverPath(product);

    app.innerHTML = `
        <button id="backToProducts" class="back-link">
            ← All products
        </button>

        <section class="product-hero">
            <div class="product-hero-image">
                <img
                    src="${safeCover}"
                    alt="${safeName}"
                    onerror="this.style.display='none'"
                >
            </div>

            <div class="product-hero-information">
                <div>
                    <p class="eyebrow">QC Product Archive</p>
                    <h1 class="product-hero-title">${safeName}</h1>
                    <p class="product-hero-season">${safeSeason}</p>
                </div>

                <div class="product-hero-index">
                    <span>
                        ${product.categories.length}
                        ${product.categories.length === 1
                            ? "category"
                            : "categories"}
                    </span>

                    <span>SHTYJ</span>
                </div>
            </div>
        </section>

        <section>
            <p class="eyebrow">Select a category</p>
            <h2 class="categories-title">Image Index</h2>

            <div class="category-list">
                ${categoryRows}
            </div>
        </section>
    `;

    document
        .getElementById("backToProducts")
        .addEventListener("click", showHomepage);

    document.querySelectorAll(".category-row").forEach((button) => {
        button.addEventListener("click", () => {
            showGallery(product, button.dataset.category);
        });
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function showGallery(
    product,
    category,
    pushHistory = true
) {
    currentProduct = product;
    currentCategory = category;

    if (pushHistory) {
        updateUrl(product.name, category);
    }

    app.innerHTML = `
        <section class="loading-screen">
            <p>Loading photographs</p>
        </section>
    `;

    currentImages = await loadCategoryImages(product, category);

    const galleryItems = currentImages.map((imagePath, index) => {
        const safeProductName = escapeHtml(product.name);
        const safeCategory = escapeHtml(categoryLabel(category));

        return `
            <button
                class="gallery-item"
                data-image-index="${index}"
                aria-label="Open image ${index + 1}"
            >
                <img
                    src="${imagePath}"
                    alt="${safeProductName} ${safeCategory} QC image ${index + 1}"
                    loading="lazy"
                >
            </button>
        `;
    }).join("");

    app.innerHTML = `
        <button id="backToProduct" class="back-link">
            ← ${escapeHtml(product.name)}
        </button>

        <section class="gallery-header">
            <div>
                <p class="eyebrow">QC Category</p>
                <h1 class="gallery-title">
                    ${escapeHtml(categoryLabel(category))}
                </h1>
            </div>

            <div class="gallery-information">
                <p class="gallery-product">
                    ${escapeHtml(product.name)}
                </p>

                <p class="gallery-count">
                    ${currentImages.length}
                    ${currentImages.length === 1
                        ? "photograph"
                        : "photographs"}
                </p>
            </div>
        </section>

        ${
            currentImages.length > 0
                ? `<section class="gallery">${galleryItems}</section>`
                : `
                    <section class="empty-message">
                        No photographs are currently available.
                    </section>
                `
        }
    `;

    document
        .getElementById("backToProduct")
        .addEventListener("click", () => showProduct(product));

    document.querySelectorAll(".gallery-item").forEach((button) => {
        button.addEventListener("click", () => {
            openLightbox(Number(button.dataset.imageIndex));
        });
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
}

function openLightbox(index) {
    if (!currentImages.length) {
        return;
    }

    currentImageIndex = index;
    updateLightbox();

    lightbox.classList.remove("hidden");
    document.body.classList.add("lightbox-open");
}

function closeLightbox() {
    lightbox.classList.add("hidden");
    document.body.classList.remove("lightbox-open");
}

function updateLightbox() {
    lightboxImage.src = currentImages[currentImageIndex];

    lightboxTitle.textContent = [
        currentProduct?.name,
        categoryLabel(currentCategory || "")
    ]
        .filter(Boolean)
        .join(" / ");

    imageCounter.textContent =
        `${formatNumber(currentImageIndex + 1)} / ` +
        `${formatNumber(currentImages.length)}`;
}

function showPreviousImage() {
    if (!currentImages.length) {
        return;
    }

    currentImageIndex =
        (currentImageIndex - 1 + currentImages.length) %
        currentImages.length;

    updateLightbox();
}

function showNextImage() {
    if (!currentImages.length) {
        return;
    }

    currentImageIndex =
        (currentImageIndex + 1) % currentImages.length;

    updateLightbox();
}

homeButton.addEventListener("click", showHomepage);
closeLightboxButton.addEventListener("click", closeLightbox);
previousImageButton.addEventListener("click", showPreviousImage);
nextImageButton.addEventListener("click", showNextImage);

lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) {
        closeLightbox();
    }
});

document.addEventListener("keydown", (event) => {
    if (lightbox.classList.contains("hidden")) {
        return;
    }

    if (event.key === "Escape") {
        closeLightbox();
    }

    if (event.key === "ArrowLeft") {
        showPreviousImage();
    }

    if (event.key === "ArrowRight") {
        showNextImage();
    }
});

window.addEventListener("popstate", openPageFromUrl);

loadProducts();

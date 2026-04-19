async function checkAdminSession() {
  const { data, error } = await supabaseClient.auth.getSession();

  if (error || !data.session) {
    window.location.href = "login.html";
    return null;
  }

  const authUser = data.session.user;

  if (!authUser) {
    window.location.href = "login.html";
    return null;
  }

  const { data: userData, error: userError } = await supabaseClient
    .from("users")
    .select("*")
    .eq("auth_id", authUser.id)
    .single();

  if (userError || !userData) {
    console.error("User fetch error:", userError);
    await supabaseClient.auth.signOut();
    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
    return null;
  }

  localStorage.setItem("currentUser", JSON.stringify(userData));

  const welcomeAdmin = document.getElementById("welcomeAdmin");
  if (welcomeAdmin) {
    welcomeAdmin.textContent = `Welcome, ${userData.name}`;
  }

  return userData;
}

async function loadDashboard() {
  const user = await checkAdminSession();
  if (!user) return;

  const { data: books, error: booksError } = await supabaseClient
    .from("books")
    .select("*");

  if (booksError) {
    console.error("Books fetch error:", booksError);
    return;
  }

  const totalBooks = books.length;

  let availableBooks = 0;

  books.forEach(book => {
    availableBooks += book.available_copies || 0;
  });

  const { data: issued, error: issuedError } = await supabaseClient
    .from("issued_books")
    .select("*");

  if (issuedError) {
    console.error("Issued books fetch error:", issuedError);
    return;
  }

  const issuedBooks = issued.filter(b => b.status === "issued").length;
  const returnedBooks = issued.filter(b => b.status === "returned").length;

  let overdueCount = 0;
  let totalFine = 0;

  const today = new Date();

  issued.forEach(record => {
    if (!record.due_date) return;

    const due = new Date(record.due_date);

    if (record.status === "issued" && today > due) {
      overdueCount++;
    }

    totalFine += Number(record.fine_amount || 0);
  });

  document.getElementById("totalBooks").textContent = totalBooks;
  document.getElementById("issuedBooks").textContent = issuedBooks;
  document.getElementById("availableBooks").textContent = availableBooks;
  document.getElementById("returnedBooks").textContent = returnedBooks;
  document.getElementById("overdueBooks").textContent = overdueCount;
  document.getElementById("totalFine").textContent = "₹" + totalFine;
}

const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
  });
}

loadDashboard();
lucide.createIcons();
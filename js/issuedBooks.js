const issuedBooksTableBody = document.getElementById("issuedBooksTableBody");
const welcomeAdmin = document.getElementById("welcomeAdmin");
const logoutBtn = document.getElementById("logoutBtn");

const FINE_PER_DAY = 5;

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

  if (userData.role !== "admin") {
    await supabaseClient.auth.signOut();
    localStorage.removeItem("currentUser");
    window.location.href = "login.html";
    return null;
  }

  localStorage.setItem("currentUser", JSON.stringify(userData));

  if (welcomeAdmin) {
    welcomeAdmin.textContent = `Welcome, ${userData.name}`;
  }

  return userData;
}

function calculateFine(dueDate, status, returnDate) {
  if (!dueDate) return 0;

  const due = new Date(dueDate);
  let compareDate = new Date();

  if (status === "returned" && returnDate) {
    compareDate = new Date(returnDate);
  }

  due.setHours(0, 0, 0, 0);
  compareDate.setHours(0, 0, 0, 0);

  const diffMs = compareDate - due;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays > 0) {
    return diffDays * FINE_PER_DAY;
  }

  return 0;
}

async function fetchIssuedBooks() {
  const { data: issuedData, error: issuedError } = await supabaseClient
    .from("issued_books")
    .select("*")
    .order("issue_date", { ascending: false });

  if (issuedError) {
    console.error("Error fetching issued books:", issuedError);
    alert("Failed to fetch issued books.");
    return;
  }

  const { data: booksData, error: booksError } = await supabaseClient
    .from("books")
    .select("id, title, available_copies");

  if (booksError) {
    console.error("Error fetching books:", booksError);
    alert("Failed to fetch book titles.");
    return;
  }

  const booksMap = {};
  booksData.forEach((book) => {
    booksMap[book.id] = {
      title: book.title,
      available_copies: book.available_copies
    };
  });

  issuedBooksTableBody.innerHTML = "";

  if (!issuedData || issuedData.length === 0) {
    issuedBooksTableBody.innerHTML = `
      <tr>
        <td colspan="8">No issued books found.</td>
      </tr>
    `;
    return;
  }

  for (const record of issuedData) {
    const bookTitle = booksMap[record.book_id]?.title || "Unknown Book";
    const fine = calculateFine(record.due_date, record.status, record.return_date);

    if (record.fine_amount !== fine) {
      await supabaseClient
        .from("issued_books")
        .update({ fine_amount: fine })
        .eq("id", record.id);
    }

    const row = document.createElement("tr");

    const isOverdue =
      record.status === "issued" &&
      record.due_date &&
      new Date() > new Date(record.due_date);

    if (isOverdue) {
      row.classList.add("overdue-row");
    }

    const statusText = isOverdue
      ? `<span class="overdue-text">Overdue</span>`
      : record.status;

    row.innerHTML = `
      <td>${bookTitle}</td>
      <td>${record.student_name}</td>
      <td>${record.issue_date || ""}</td>
      <td>${record.due_date || "-"}</td>
      <td>${statusText}</td>
      <td>₹${fine}</td>
      <td>${record.return_date || "-"}</td>
      <td>
        ${
          record.status === "issued"
            ? `<button class="return-btn">Return</button>`
            : `<span>Returned</span>`
        }
      </td>
    `;

    if (record.status === "issued") {
      row.querySelector(".return-btn").addEventListener("click", async () => {
        await returnBook(record, booksMap);
      });
    }

    issuedBooksTableBody.appendChild(row);
  }
}

async function returnBook(record, booksMap) {
  const confirmed = confirm("Mark this book as returned?");
  if (!confirmed) return;

  const today = new Date().toISOString().split("T")[0];
  const fine = calculateFine(record.due_date, "returned", today);

  const { error: returnError } = await supabaseClient
    .from("issued_books")
    .update({
      status: "returned",
      return_date: today,
      fine_amount: fine
    })
    .eq("id", record.id);

  if (returnError) {
    console.error("Error returning book:", returnError);
    alert("Failed to return book.");
    return;
  }

  const currentAvailable = booksMap[record.book_id]?.available_copies || 0;

  const { error: updateBookError } = await supabaseClient
    .from("books")
    .update({
      available_copies: currentAvailable + 1
    })
    .eq("id", record.book_id);

  if (updateBookError) {
    console.error("Error updating book copies:", updateBookError);
    alert("Book marked returned, but copies update failed.");
    return;
  }

  alert(`Book returned successfully! Fine: ₹${fine}`);
  fetchIssuedBooks();
}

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

document.addEventListener("DOMContentLoaded", async () => {
  const user = await checkAdminSession();
  if (!user) return;

  await fetchIssuedBooks();
});
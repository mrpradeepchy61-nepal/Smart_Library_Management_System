document.addEventListener("DOMContentLoaded", async () => {
  const bookForm = document.getElementById("bookForm");
  const bookMessage = document.getElementById("bookMessage");
  const booksTableBody = document.getElementById("booksTableBody");
  const formHeading = document.getElementById("formHeading");
  const bookSubmitBtn = document.getElementById("bookSubmitBtn");
  const cancelEditBtn = document.getElementById("cancelEditBtn");
  const searchInput = document.getElementById("searchInput");
  const categoryFilter = document.getElementById("categoryFilter");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const resultCount = document.getElementById("resultCount");
  const welcomeAdmin = document.getElementById("welcomeAdmin");
  const logoutBtn = document.getElementById("logoutBtn");

  let editBookId = null;
  let currentEditingBook = null;
  let allBooks = [];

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

  function updateResultCount(count) {
    if (!resultCount) return;
    resultCount.textContent = `Showing ${count} book${count !== 1 ? "s" : ""}`;
  }

  function populateCategoryFilter(books) {
    if (!categoryFilter) return;

    const categories = [
      ...new Set(
        books
          .map((book) => (book.category || "").trim())
          .filter((category) => category !== "")
      )
    ];

    categoryFilter.innerHTML = `<option value="">All Categories</option>`;

    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      categoryFilter.appendChild(option);
    });
  }

  function renderBooks(books) {
    if (!booksTableBody) return;

    booksTableBody.innerHTML = "";

    if (!books || books.length === 0) {
      booksTableBody.innerHTML = `
        <tr>
          <td colspan="6">No books found.</td>
        </tr>
      `;
      updateResultCount(0);
      return;
    }

    books.forEach((book) => {
      const row = document.createElement("tr");

      row.innerHTML = `
        <td>${book.title}</td>
        <td>${book.author}</td>
        <td>${book.category || ""}</td>
        <td>${book.total_copies}</td>
        <td>${book.available_copies}</td>
        <td>
          <button class="issue-btn">Issue</button>
          <button class="edit-btn">Edit</button>
          <button class="delete-btn">Delete</button>
        </td>
      `;

      row.querySelector(".issue-btn").addEventListener("click", () => {
        issueBook(book);
      });

      row.querySelector(".edit-btn").addEventListener("click", () => {
        fillEditForm(book);
      });

      row.querySelector(".delete-btn").addEventListener("click", async () => {
        await deleteBook(book.id);
      });

      booksTableBody.appendChild(row);
    });

    updateResultCount(books.length);
  }

  function applyFilters() {
    const searchText = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const selectedCategory = categoryFilter ? categoryFilter.value.toLowerCase().trim() : "";

    const filteredBooks = allBooks.filter((book) => {
      const matchesSearch =
        book.title.toLowerCase().includes(searchText) ||
        book.author.toLowerCase().includes(searchText) ||
        (book.category && book.category.toLowerCase().includes(searchText));

      const matchesCategory =
        !selectedCategory ||
        (book.category && book.category.toLowerCase() === selectedCategory);

      return matchesSearch && matchesCategory;
    });

    renderBooks(filteredBooks);
  }

  async function fetchBooks() {
    const { data, error } = await supabaseClient
      .from("books")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching books:", error);
      if (bookMessage) {
        bookMessage.textContent = "Failed to load books.";
        bookMessage.style.color = "red";
      }
      return;
    }

    allBooks = data || [];
    populateCategoryFilter(allBooks);
    applyFilters();
  }

  function fillEditForm(book) {
    editBookId = book.id;
    currentEditingBook = book;

    document.getElementById("title").value = book.title || "";
    document.getElementById("author").value = book.author || "";
    document.getElementById("category").value = book.category || "";
    document.getElementById("totalCopies").value = book.total_copies || 1;
    document.getElementById("description").value = book.description || "";

    if (formHeading) formHeading.textContent = "Edit Book";
    if (bookSubmitBtn) bookSubmitBtn.textContent = "Update Book";
    if (cancelEditBtn) cancelEditBtn.style.display = "inline-block";

    if (bookMessage) {
      bookMessage.textContent = "Editing selected book...";
      bookMessage.style.color = "orange";
    }
  }

  function resetForm() {
    editBookId = null;
    currentEditingBook = null;
    if (bookForm) bookForm.reset();
    if (formHeading) formHeading.textContent = "Add New Book";
    if (bookSubmitBtn) bookSubmitBtn.textContent = "Add Book";
    if (cancelEditBtn) cancelEditBtn.style.display = "none";
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      resetForm();
      if (bookMessage) {
        bookMessage.textContent = "Edit cancelled.";
        bookMessage.style.color = "orange";
      }
    });
  }

  if (bookForm) {
    bookForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const title = document.getElementById("title").value.trim();
      const author = document.getElementById("author").value.trim();
      const category = document.getElementById("category").value.trim();
      const totalCopies = parseInt(document.getElementById("totalCopies").value, 10);
      const description = document.getElementById("description").value.trim();

      if (!title || !author || !totalCopies) {
        if (bookMessage) {
          bookMessage.textContent = "Please fill all required fields.";
          bookMessage.style.color = "red";
        }
        return;
      }

      if (editBookId !== null) {
        const oldTotal = currentEditingBook.total_copies;
        const oldAvailable = currentEditingBook.available_copies;
        const issuedCount = oldTotal - oldAvailable;

        if (totalCopies < issuedCount) {
          if (bookMessage) {
            bookMessage.textContent =
              `You cannot set total copies less than issued books (${issuedCount}).`;
            bookMessage.style.color = "red";
          }
          return;
        }

        const newAvailable = totalCopies - issuedCount;

        const { error } = await supabaseClient
          .from("books")
          .update({
            title,
            author,
            category,
            total_copies: totalCopies,
            available_copies: newAvailable,
            description
          })
          .eq("id", editBookId);

        if (error) {
          console.error("Error updating book:", error);
          if (bookMessage) {
            bookMessage.textContent = "Failed to update book.";
            bookMessage.style.color = "red";
          }
          return;
        }

        if (bookMessage) {
          bookMessage.textContent = "Book updated successfully!";
          bookMessage.style.color = "success-message";
        }

        resetForm();
        await fetchBooks();
        return;
      }

      const { error } = await supabaseClient.from("books").insert([
        {
          title,
          author,
          category,
          total_copies: totalCopies,
          available_copies: totalCopies,
          description
        }
      ]);

      if (error) {
        console.error("Error adding book:", error);
        if (bookMessage) {
          bookMessage.textContent = "Failed to add book.";
          bookMessage.style.color = "red";
        }
        return;
      }

      if (bookMessage) {
        bookMessage.textContent = "Book added successfully!";
        bookMessage.style.color = "success-message";
      }

      bookForm.reset();
      await fetchBooks();
    });
  }

  async function deleteBook(bookId) {
    const confirmed = confirm("Are you sure you want to delete this book?");
    if (!confirmed) return;

    const { error } = await supabaseClient
      .from("books")
      .delete()
      .eq("id", bookId);

    if (error) {
      console.error("Error deleting book:", error);
      alert("Failed to delete book.");
      return;
    }

    if (bookMessage) {
      bookMessage.textContent = "Book deleted successfully!";
      bookMessage.style.color = "success-message";
    }

    await fetchBooks();
  }

  async function issueBook(book) {
    const studentName = prompt("Enter student name:");

    if (!studentName) return;

    if (book.available_copies <= 0) {
      alert("No copies available!");
      return;
    }

    const issueDateObj = new Date();
    const dueDateObj = new Date();
    dueDateObj.setDate(issueDateObj.getDate() + 20);

    const issueDate = issueDateObj.toISOString().split("T")[0];
    const dueDate = dueDateObj.toISOString().split("T")[0];

    const { error: issueError } = await supabaseClient
      .from("issued_books")
      .insert([
        {
          book_id: book.id,
          student_name: studentName,
          issue_date: issueDate,
          due_date: dueDate,
          status: "issued"
        }
      ]);

    if (issueError) {
      console.error("Error issuing book:", issueError);
      alert("Failed to issue book.");
      return;
    }

    const { error: updateError } = await supabaseClient
      .from("books")
      .update({
        available_copies: book.available_copies - 1
      })
      .eq("id", book.id);

    if (updateError) {
      console.error("Error updating available copies:", updateError);
      alert("Book issued, but failed to update available copies.");
      return;
    }

    alert("Book issued successfully!");
    await fetchBooks();
  }

  if (searchInput) {
    searchInput.addEventListener("input", applyFilters);
  }

  if (categoryFilter) {
    categoryFilter.addEventListener("change", applyFilters);
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      if (categoryFilter) categoryFilter.value = "";
      applyFilters();
    });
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

  const user = await checkAdminSession();
  if (!user) return;

  await fetchBooks();
});
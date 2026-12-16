import sqlite3 from 'sqlite3'
import { promisify } from 'util'
import path from 'path'
import { AsyncLocalStorage } from 'async_hooks'
import { getExpenseType, normalizeExpenseCategory } from '../domain/expenseCategories'

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, '../../database.sqlite')

class Database {
  private db: sqlite3.Database
  private operationTail: Promise<void> = Promise.resolve()
  private transactionContext = new AsyncLocalStorage<boolean>()

  constructor() {
    // Открываем базу данных в режиме чтения и записи с созданием при отсутствии
    this.db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
      if (err) {
        console.error('❌ Ошибка открытия базы данных:', err)
        throw err
      }
    })
  }

  async init(): Promise<void> {
    const run = promisify(this.db.run.bind(this.db))

    // Таблица для аренды помещений (VozmiMenja)
    await run(`
      CREATE TABLE IF NOT EXISTS equipment (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price_per_day REAL NOT NULL,
        pricing TEXT,
        quantity INTEGER NOT NULL,
        available_quantity INTEGER NOT NULL,
        images TEXT NOT NULL,
        description TEXT NOT NULL,
        specifications TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Бронирования помещений (VozmiMenja)
    await run(`
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        equipment_id TEXT NOT NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        total_price REAL NOT NULL,
        comment TEXT,
        source_page TEXT,
        referrer TEXT,
        utm_source TEXT,
        utm_medium TEXT,
        utm_campaign TEXT,
        utm_content TEXT,
        scenario TEXT,
        lead_result TEXT,
        lead_revenue REAL,
        last_contacted_at DATETIME,
        status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'active', 'completed', 'cancelled')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES equipment (id)
      )
    `)

    const bookingColumns = [
      ['comment', 'TEXT'],
      ['equipment_ids', 'TEXT'],
      ['start_time', 'TEXT'],
      ['end_time', 'TEXT'],
      ['office_id', 'INTEGER'],
      ['office_name', 'TEXT'],
      ['preferred_contact', 'TEXT'],
      ['delivery_method', 'TEXT'],
      ['delivery_address', 'TEXT'],
      ['source_page', 'TEXT'],
      ['referrer', 'TEXT'],
      ['utm_source', 'TEXT'],
      ['utm_medium', 'TEXT'],
      ['utm_campaign', 'TEXT'],
      ['utm_content', 'TEXT'],
      ['scenario', 'TEXT'],
      ['lead_result', 'TEXT'],
      ['lead_revenue', 'REAL'],
      ['last_contacted_at', 'DATETIME'],
      ['legal_offer_accepted_at', 'DATETIME'],
      ['legal_agreement_accepted_at', 'DATETIME'],
      ['legal_privacy_accepted_at', 'DATETIME'],
      ['legal_terms_version', 'TEXT'],
      ['legal_acceptance_ip', 'TEXT'],
      ['legal_acceptance_user_agent', 'TEXT'],
    ] as const

    for (const [column, definition] of bookingColumns) {
      try {
        await run(`ALTER TABLE bookings ADD COLUMN ${column} ${definition}`)
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) throw error
      }
    }

    await run(`
      CREATE TABLE IF NOT EXISTS contact_leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        source_page TEXT,
        referrer TEXT,
        utm_source TEXT,
        utm_medium TEXT,
        utm_campaign TEXT,
        utm_content TEXT,
        scenario TEXT,
        lead_result TEXT,
        lead_revenue REAL,
        last_contacted_at DATETIME,
        office_id INTEGER,
        office_name TEXT,
        delivery_method TEXT,
        preferred_contact TEXT,
        equipment_ids TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    const contactLeadColumns = [
      ['source_page', 'TEXT'],
      ['referrer', 'TEXT'],
      ['utm_source', 'TEXT'],
      ['utm_medium', 'TEXT'],
      ['utm_campaign', 'TEXT'],
      ['utm_content', 'TEXT'],
      ['scenario', 'TEXT'],
      ['lead_result', 'TEXT'],
      ['lead_revenue', 'REAL'],
      ['last_contacted_at', 'DATETIME'],
      ['office_id', 'INTEGER'],
      ['office_name', 'TEXT'],
      ['delivery_method', 'TEXT'],
      ['preferred_contact', 'TEXT'],
      ['equipment_ids', 'TEXT'],
    ] as const

    for (const [column, definition] of contactLeadColumns) {
      try {
        await run(`ALTER TABLE contact_leads ADD COLUMN ${column} ${definition}`)
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) throw error
      }
    }

    // Анонимная продуктовая воронка самостоятельной брони. Храним только
    // технический id сессии и этап — без телефона, ФИО и других персональных данных.
    await run(`
      CREATE TABLE IF NOT EXISTS booking_funnel_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        event_name TEXT NOT NULL CHECK (event_name IN (
          'equipment_view',
          'booking_view',
          'equipment_selected',
          'form_started',
          'booking_submitted'
        )),
        page_path TEXT,
        equipment_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(session_id, event_name)
      )
    `)
    await run(`CREATE INDEX IF NOT EXISTS idx_booking_funnel_created_at ON booking_funnel_events(created_at)`)

    await run(`
      CREATE TABLE IF NOT EXISTS booking_journey_events (
        session_id TEXT NOT NULL,
        source TEXT NOT NULL,
        stage TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (session_id, source, stage)
      )
    `)
    await run('CREATE INDEX IF NOT EXISTS idx_booking_journey_created_at ON booking_journey_events(created_at)')

    // Таблица для оборудования (RentAdmin)
    await run(`
      CREATE TABLE IF NOT EXISTS rental_equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        description TEXT,
        base_price REAL NOT NULL DEFAULT 0,
        catalog_equipment_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (catalog_equipment_id) REFERENCES equipment(id)
      )
    `)

    await run(`
      CREATE TABLE IF NOT EXISTS rental_equipment_instances (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        instance_number INTEGER NOT NULL,
        serial_number TEXT,
        comment TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(equipment_id, instance_number),
        FOREIGN KEY (equipment_id) REFERENCES rental_equipment (id) ON DELETE CASCADE
      )
    `)

    // Таблица для аренды оборудования (RentAdmin)
    await run(`
      CREATE TABLE IF NOT EXISTS rentals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        equipment_id INTEGER NOT NULL,
        start_date DATETIME NOT NULL,
        end_date DATETIME NOT NULL,
        customer_name TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        needs_delivery INTEGER NOT NULL DEFAULT 0,
        delivery_address TEXT,
        rental_price REAL,
        delivery_price REAL,
        delivery_costs REAL,
        source TEXT NOT NULL CHECK (source IN ('авито', 'сайт', 'рекомендация', 'карты')),
        comment TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'overdue')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (equipment_id) REFERENCES rental_equipment (id) ON DELETE CASCADE
      )
    `)

    // Таблица для связи многие-ко-многим между арендой и оборудованием
    await run(`
      CREATE TABLE IF NOT EXISTS rental_equipment_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rental_id INTEGER NOT NULL,
        equipment_id INTEGER NOT NULL,
        instance_number INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (rental_id) REFERENCES rentals (id) ON DELETE CASCADE,
        FOREIGN KEY (equipment_id) REFERENCES rental_equipment (id) ON DELETE CASCADE
      )
    `)

    // Добавляем колонку instance_number к существующим таблицам (миграция)
    try {
      await run(`
        ALTER TABLE rental_equipment_items ADD COLUMN instance_number INTEGER DEFAULT 1
      `)
    } catch (error: any) {
      // Игнорируем ошибку, если колонка уже существует
      if (!error.message?.includes('duplicate column name')) {
        throw error
      }
    }

    // Таблица расходов (RentAdmin)
    await run(`
      CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        description TEXT NOT NULL,
        amount REAL NOT NULL,
        date DATETIME NOT NULL,
        category TEXT NOT NULL DEFAULT 'Требует разбора',
        expense_type TEXT NOT NULL DEFAULT 'operational' CHECK (expense_type IN ('operational', 'capital')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Таблица статей блога
    await run(`
      CREATE TABLE IF NOT EXISTS articles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        excerpt TEXT NOT NULL,
        content TEXT NOT NULL,
        image_url TEXT,
        category TEXT NOT NULL,
        tags TEXT,
        author TEXT NOT NULL DEFAULT 'Максим Алхимов',
        published INTEGER NOT NULL DEFAULT 0,
        views INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Таблица офисов
    await run(`
      CREATE TABLE IF NOT EXISTS offices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        address TEXT,
        locker_rows TEXT NOT NULL DEFAULT '[{"row":4,"count":6,"size":"small"},{"row":3,"count":3,"size":"medium"},{"row":2,"count":2,"size":"large"},{"row":1,"count":2,"size":"large"}]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    await run(`
      CREATE TABLE IF NOT EXISTS locker_commands (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        office_id INTEGER NOT NULL,
        locker_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'done', 'failed')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        taken_at DATETIME,
        finished_at DATETIME,
        error TEXT,
        FOREIGN KEY (office_id) REFERENCES offices (id) ON DELETE CASCADE,
        FOREIGN KEY (locker_id) REFERENCES lockers (id) ON DELETE CASCADE
      )
    `)

    await run(`
      CREATE TABLE IF NOT EXISTS postomat_devices (
        office_id INTEGER PRIMARY KEY,
        last_seen DATETIME,
        online INTEGER NOT NULL DEFAULT 0,
        version TEXT,
        uptime INTEGER,
        hostname TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (office_id) REFERENCES offices (id) ON DELETE CASCADE
      )
    `)

    // Создаём офис по умолчанию если нет ни одного
    const officeCount = await this.get('SELECT COUNT(*) as cnt FROM offices')
    if (officeCount.cnt === 0) {
      await run(`INSERT INTO offices (name, address) VALUES ('Офис 1', '')`)
    }

    // Таблица ячеек постомата
    await run(`
      CREATE TABLE IF NOT EXISTS lockers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        locker_number TEXT NOT NULL UNIQUE,
        access_code TEXT NOT NULL,
        description TEXT,
        size TEXT NOT NULL DEFAULT 'medium',
        row_number INTEGER NOT NULL DEFAULT 1,
        position_in_row INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Добавляем office_id в таблицы (миграция)
    try {
      await run(`ALTER TABLE rentals ADD COLUMN office_id INTEGER NOT NULL DEFAULT 1`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    try {
      await run(`ALTER TABLE lockers ADD COLUMN office_id INTEGER NOT NULL DEFAULT 1`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    try {
      await run(`ALTER TABLE expenses ADD COLUMN office_id INTEGER NOT NULL DEFAULT 1`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    try {
      await run(`ALTER TABLE expenses ADD COLUMN expense_type TEXT NOT NULL DEFAULT 'operational'`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    // Нормализуем старые свободные категории через тот же справочник, что и API:
    // единый источник не даёт новой категории молча превратиться в «Требует разбора»
    // при следующем старте. Обновляем только строки, где значение реально меняется.
    const storedCategories = await this.all('SELECT DISTINCT category, expense_type FROM expenses')
    for (const row of storedCategories) {
      const category = normalizeExpenseCategory(row.category)
      const expenseType = getExpenseType(category)
      if (category !== row.category || expenseType !== row.expense_type) {
        await this.run(
          'UPDATE expenses SET category = ?, expense_type = ? WHERE category IS ? AND expense_type IS ?',
          [category, expenseType, row.category, row.expense_type]
        )
      }
    }

    // Добавляем поля size, row_number, position_in_row если их нет
    try {
      await run(`ALTER TABLE lockers ADD COLUMN size TEXT NOT NULL DEFAULT 'medium'`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) {
        throw error
      }
    }

    try {
      await run(`ALTER TABLE lockers ADD COLUMN row_number INTEGER NOT NULL DEFAULT 1`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) {
        throw error
      }
    }

    try {
      await run(`ALTER TABLE lockers ADD COLUMN position_in_row INTEGER NOT NULL DEFAULT 1`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) {
        throw error
      }
    }

    // Добавляем поле items для хранения списка предметов в ячейке
    try {
      await run(`ALTER TABLE lockers ADD COLUMN items TEXT`)
      console.log('✅ Добавлено поле items в таблицу lockers')
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) {
        throw error
      }
    }

    // Обновляем существующие записи, у которых items = NULL
    try {
      await run(`UPDATE lockers SET items = '[]' WHERE items IS NULL`)
      console.log('✅ Обновлены существующие ячейки с пустым items')
    } catch (error: any) {
      console.error('Ошибка обновления items:', error)
    }

    // Миграция: needs_check для локеров
    try {
      await run(`ALTER TABLE lockers ADD COLUMN needs_check INTEGER NOT NULL DEFAULT 0`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    // Миграция: locker_id для аренд
    try {
      await run(`ALTER TABLE rentals ADD COLUMN locker_id INTEGER REFERENCES lockers(id)`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    try {
      await run(`
        UPDATE rentals
        SET customer_phone = '8' || SUBSTR(
          REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, '+', ''), '-', ''), ' ', ''), '(', ''), ')', ''),
          2,
          10
        )
        WHERE LENGTH(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, '+', ''), '-', ''), ' ', ''), '(', ''), ')', '')) = 11
          AND SUBSTR(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(customer_phone, '+', ''), '-', ''), ' ', ''), '(', ''), ')', ''), 1, 1) = '7'
      `)
    } catch (error: any) {
      console.error('Ошибка нормализации телефонов аренд:', error)
    }

    // Миграция: замена UNIQUE(locker_number) на UNIQUE(locker_number, office_id)
    // чтобы разные офисы могли иметь ячейки с одинаковыми номерами
    try {
      const tableInfo = await this.get(`SELECT sql FROM sqlite_master WHERE type='table' AND name='lockers'`)
      if (tableInfo && tableInfo.sql && tableInfo.sql.includes('locker_number TEXT NOT NULL UNIQUE')) {
        await run(`PRAGMA foreign_keys = OFF`)
        await run(`BEGIN TRANSACTION`)
        try {
          await run(`CREATE TABLE lockers_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            locker_number TEXT NOT NULL,
            access_code TEXT NOT NULL,
            description TEXT,
            size TEXT NOT NULL DEFAULT 'medium',
            row_number INTEGER NOT NULL DEFAULT 1,
            position_in_row INTEGER NOT NULL DEFAULT 1,
            is_active INTEGER NOT NULL DEFAULT 1,
            items TEXT,
            office_id INTEGER NOT NULL DEFAULT 1,
            needs_check INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(locker_number, office_id)
          )`)
          await run(`INSERT INTO lockers_new SELECT id, locker_number, access_code, description, size, row_number, position_in_row, is_active, items, office_id, needs_check, created_at, updated_at FROM lockers`)
          await run(`DROP TABLE lockers`)
          await run(`ALTER TABLE lockers_new RENAME TO lockers`)
          await run(`CREATE INDEX IF NOT EXISTS idx_lockers_office_id ON lockers(office_id)`)
          await run(`COMMIT`)
          console.log('✅ Миграция lockers: UNIQUE(locker_number) → UNIQUE(locker_number, office_id)')
        } catch (e) {
          await run(`ROLLBACK`)
          throw e
        }
        await run(`PRAGMA foreign_keys = ON`)
      }
    } catch (error: any) {
      console.error('Ошибка миграции lockers unique constraint:', error)
    }

    // Таблица администраторов
    await run(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        phone TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('superadmin', 'admin')),
        name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)

    // Миграция: user_id в offices
    try {
      await run(`ALTER TABLE offices ADD COLUMN user_id INTEGER REFERENCES admin_users(id)`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    // Миграция: user_id в rental_equipment
    try {
      await run(`ALTER TABLE rental_equipment ADD COLUMN user_id INTEGER REFERENCES admin_users(id)`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    // Миграция: office_id в rental_equipment
    try {
      await run(`ALTER TABLE rental_equipment ADD COLUMN office_id INTEGER REFERENCES offices(id)`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    // Явная связь офисной позиции админки с товаром публичного каталога.
    // Nullable сохраняет обратную совместимость: несопоставленные позиции
    // остаются доступными в админке, но не подставляются в аренду автоматически.
    try {
      await run(`ALTER TABLE rental_equipment ADD COLUMN catalog_equipment_id TEXT REFERENCES equipment(id)`)
    } catch (error: any) {
      if (!error.message?.includes('duplicate column name')) throw error
    }

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rental_equipment_catalog_office
      ON rental_equipment(catalog_equipment_id, office_id)
    `)

    // Синхронизация экземпляров оборудования по quantity
    try {
      const rentalEquipmentRows = await this.all(`
        SELECT id, quantity
        FROM rental_equipment
      `)

      for (const row of rentalEquipmentRows as Array<{ id: number; quantity: number }>) {
        for (let instanceNumber = 1; instanceNumber <= (row.quantity || 0); instanceNumber++) {
          await this.run(`
            INSERT OR IGNORE INTO rental_equipment_instances (equipment_id, instance_number)
            VALUES (?, ?)
          `, [row.id, instanceNumber])
        }

        await this.run(`
          DELETE FROM rental_equipment_instances
          WHERE equipment_id = ? AND instance_number > ?
        `, [row.id, row.quantity || 0])
      }
    } catch (error: any) {
      console.error('Ошибка синхронизации rental_equipment_instances:', error)
    }

    // Таблица заметок о клиентах (по номеру телефона)
    await run(`
      CREATE TABLE IF NOT EXISTS customer_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_phone TEXT NOT NULL,
        tag TEXT CHECK (tag IN ('vip', 'regular', 'problem', NULL)),
        note TEXT,
        office_id INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(customer_phone, office_id)
      )
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_customer_notes_phone ON customer_notes(customer_phone);
    `)

    // Таблица связи ячеек постомата с оборудованием
    await run(`
      CREATE TABLE IF NOT EXISTS locker_equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        locker_id INTEGER NOT NULL,
        equipment_id INTEGER NOT NULL,
        instance_number INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (locker_id) REFERENCES lockers (id) ON DELETE CASCADE,
        FOREIGN KEY (equipment_id) REFERENCES rental_equipment (id) ON DELETE CASCADE
      )
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_locker_equipment_locker_id ON locker_equipment(locker_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_locker_equipment_equipment_id ON locker_equipment(equipment_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rental_equipment_instances_equipment_id ON rental_equipment_instances(equipment_id);
    `)

    // Индексы для VozmiMenja
    await run(`
      CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment(category);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_bookings_equipment_id ON bookings(equipment_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_bookings_dates ON bookings(start_date, end_date);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_bookings_created_at ON bookings(created_at);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_bookings_campaign_created
      ON bookings(utm_source, utm_campaign, created_at);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_contact_leads_status ON contact_leads(status);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_contact_leads_created_at ON contact_leads(created_at);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_contact_leads_campaign_created
      ON contact_leads(utm_source, utm_campaign, created_at);
    `)

    // Индексы для RentAdmin
    await run(`
      CREATE INDEX IF NOT EXISTS idx_rentals_equipment_id ON rentals(equipment_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rentals_dates ON rentals(start_date, end_date);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rentals_status ON rentals(status);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rentals_office_id ON rentals(office_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_lockers_office_id ON lockers(office_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_locker_commands_office_status_created
      ON locker_commands(office_id, status, created_at);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_locker_commands_status_taken_at
      ON locker_commands(status, taken_at);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_expenses_office_id ON expenses(office_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rental_equipment_items_rental_id ON rental_equipment_items(rental_id);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_rental_equipment_items_equipment_id ON rental_equipment_items(equipment_id);
    `)

    // Индексы для блога
    await run(`
      CREATE INDEX IF NOT EXISTS idx_articles_slug ON articles(slug);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published);
    `)

    await run(`
      CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
    `)

    // SQLite по умолчанию не проверяет внешние ключи. Включаем после миграций:
    // каскады (ячейки, позиции аренды) начинают работать, а удаление записей,
    // на которые ссылаются другие, отклоняется вместо тихого появления «сирот».
    await run('PRAGMA foreign_keys = ON')
  }

  get instance(): sqlite3.Database {
    return this.db
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operationTail.then(operation)
    this.operationTail = result.then(() => undefined, () => undefined)
    return result
  }

  private runDirect(sql: string, params: any[] = []): Promise<sqlite3.RunResult> {
    return new Promise((resolve, reject) => {
      this.db.run(sql, params, function(err) {
        if (err) reject(err)
        else resolve(this)
      })
    })
  }

  private getDirect(sql: string, params: any[] = []): Promise<any> {
    return new Promise((resolve, reject) => {
      this.db.get(sql, params, (err, row) => {
        if (err) reject(err)
        else resolve(row)
      })
    })
  }

  private allDirect(sql: string, params: any[] = []): Promise<any[]> {
    return new Promise((resolve, reject) => {
      this.db.all(sql, params, (err, rows) => {
        if (err) reject(err)
        else resolve(rows || [])
      })
    })
  }

  async withImmediateTransaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) {
      throw new Error('Nested database transactions are not supported')
    }

    return this.enqueue(() => this.transactionContext.run(true, async () => {
      await this.runDirect('BEGIN IMMEDIATE')
      try {
        const result = await operation()
        await this.runDirect('COMMIT')
        return result
      } catch (error) {
        try {
          await this.runDirect('ROLLBACK')
        } catch {
          // Preserve the original transaction error.
        }
        throw error
      }
    }))
  }

  // Helper methods with proper typing
  async run(sql: string, params: any[] = []): Promise<sqlite3.RunResult> {
    return this.transactionContext.getStore()
      ? this.runDirect(sql, params)
      : this.enqueue(() => this.runDirect(sql, params))
  }

  async get(sql: string, params: any[] = []): Promise<any> {
    return this.transactionContext.getStore()
      ? this.getDirect(sql, params)
      : this.enqueue(() => this.getDirect(sql, params))
  }

  async all(sql: string, params: any[] = []): Promise<any[]> {
    return this.transactionContext.getStore()
      ? this.allDirect(sql, params)
      : this.enqueue(() => this.allDirect(sql, params))
  }

  async close(): Promise<void> {
    return this.enqueue(() => new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) reject(err)
        else resolve()
      })
    }))
  }
}

export const database = new Database()

// Export helper functions
export const run = (sql: string, params: any[] = []) => database.run(sql, params)
export const get = (sql: string, params: any[] = []) => database.get(sql, params)
export const all = (sql: string, params: any[] = []) => database.all(sql, params)
